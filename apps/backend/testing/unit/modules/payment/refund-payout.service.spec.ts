import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { RefundPayoutService } from '../../../../src/modules/payment/refund-payout.service.js';

const refundId = '00000000-0000-4000-8000-000000000301';
const bookingId = '00000000-0000-4000-8000-000000000302';
const attemptId = '00000000-0000-4000-8000-000000000303';
const actorId = '00000000-0000-4000-8000-000000000304';
const uploadIntentId = '00000000-0000-4000-8000-000000000305';
const mediaAssetId = '00000000-0000-4000-8000-000000000306';
const attemptedAt = new Date(Date.now() - 60_000);

function harness(
  options: {
    refundStatus?: string;
    attemptStatus?: string;
    approvedAmount?: string;
    cancellationRequestId?: string | null;
    cancellationStatus?: string;
    participantStatus?: string;
  } = {},
) {
  const writes: Array<{ sql: string; args: unknown[] }> = [];
  const refund = {
    id: refundId,
    booking_id: bookingId,
    booking_reference: 'NUN-B-301',
    participant_reference: 'NUN-P-301',
    booking_participant_id: '00000000-0000-4000-8000-000000000307',
    booking_cancellation_request_id: options.cancellationRequestId ?? null,
    status: options.refundStatus ?? 'APPROVED',
    requested_amount: '500000',
    approved_amount: options.approvedAmount ?? '500000.00',
    currency: 'IDR',
  };
  const attempt = {
    id: attemptId,
    refund_id: refundId,
    attempt_number: 1,
    intended_amount: '500000',
    currency: 'IDR',
    status: options.attemptStatus ?? 'PENDING',
    external_reference: 'BANK-REF-301',
    attempted_at: attemptedAt,
    payout_id: null,
  };
  const tx = {
    $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('SELECT booking_id::text AS booking_id FROM refunds'))
        return [{ booking_id: bookingId }];
      if (sql.includes('FROM bookings WHERE id = $1::uuid FOR UPDATE')) return [{ id: bookingId }];
      if (sql.includes('FROM refunds refund')) return [refund];
      if (sql.includes('FROM booking_cancellation_requests cancellation'))
        return [
          {
            status: options.cancellationStatus ?? 'APPROVED',
            requested_by_type: 'CUSTOMER',
            scope_type: 'PARTICIPANT',
            participant_id: '00000000-0000-4000-8000-000000000307',
            participant_status: options.participantStatus ?? 'CANCELLED',
          },
        ];
      if (sql.includes('FROM refund_payout_attempts WHERE id = $1::uuid')) return [attempt];
      if (sql.includes('FROM refund_payout_attempts WHERE refund_id = $1::uuid AND status'))
        return [];
      if (sql.includes('FROM refund_payouts WHERE refund_id = $1::uuid')) return [];
      if (sql.includes('MAX(attempt_number)')) return [{ next_number: 1 }];
      if (sql.includes('INSERT INTO refund_payout_attempts'))
        return [{ attempted_at: attemptedAt }];
      if (sql.includes('WHERE intent.refund_payout_attempt_id = $1::uuid')) return [];
      if (sql.includes('INSERT INTO media_asset_upload_intents')) {
        writes.push({ sql, args });
        return [{ expires_at: new Date(Date.now() + 15 * 60_000) }];
      }
      if (
        sql.includes('SELECT status FROM media_asset_upload_intents WHERE id = $1::uuid FOR UPDATE')
      ) {
        return [{ status: 'CLAIMED' }];
      }
      if (sql.includes('FROM media_asset_upload_intents')) {
        return [
          {
            id: uploadIntentId,
            media_asset_id: mediaAssetId,
            status: 'UPLOADED',
            purpose: 'REFUND_PROOF',
          },
        ];
      }
      if (sql.includes('FROM media_assets WHERE id = $1::uuid FOR UPDATE')) {
        return [
          {
            id: mediaAssetId,
            storage_key: 'private/proof/301',
            storage_object_version: 'v1',
            purpose: 'REFUND_PROOF',
            visibility: 'RESTRICTED',
            scan_status: 'CLEAN',
            storage_delete_reserved_at: null,
            storage_delete_started_at: null,
            storage_deleted_at: null,
          },
        ];
      }
      return [];
    }),
    $executeRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
      writes.push({ sql, args });
      return 1;
    }),
    $executeRaw: vi.fn(),
  };
  const prisma = {
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const outbox = {
    enqueue: vi.fn().mockResolvedValue({ outboxMessageId: 'refund-payout-outbox' }),
  };
  const mediaRuntime = {
    issueRefundPayoutAttemptProofUploadTarget: vi.fn().mockResolvedValue({
      method: 'PUT',
      url: 'https://upload.invalid/target',
      headers: {},
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }),
    completeRefundPayoutAttemptProofUpload: vi.fn().mockResolvedValue({
      mediaAssetId,
      uploadStatus: 'UPLOADED',
      scanStatus: 'CLEAN',
      replayed: false,
    }),
  };
  const storage = { createVersionedReadTarget: vi.fn() };
  return {
    service: new RefundPayoutService(
      prisma as unknown as PrismaService,
      audit as never,
      outbox as never,
      mediaRuntime as never,
      storage as never,
    ),
    tx,
    writes,
    audit,
    outbox,
    mediaRuntime,
    storage,
  };
}

describe('RefundPayoutService', () => {
  it('creates one exact-approved-amount attempt and moves the Refund to PROCESSING', async () => {
    const h = harness();
    const result = await h.service.createAttempt(
      refundId,
      { intendedAmount: '500000', externalReference: 'BANK-REF-301' },
      'refund-payout-create-key-0001',
      actorId,
      { requestId: 'refund-payout-301' },
    );
    expect(result).toMatchObject({
      refundId,
      attemptNumber: 1,
      status: 'PENDING',
      intendedAmount: '500000',
      currency: 'IDR',
    });
    expect(
      h.writes.some((write) => write.sql.includes("UPDATE refunds SET status = 'PROCESSING'")),
    ).toBe(true);
    expect(h.audit.record).toHaveBeenCalledOnce();
    expect(h.outbox.enqueue).toHaveBeenCalledOnce();
  });

  it('blocks payout attempt creation when the customer cancellation is not approved', async () => {
    const h = harness({
      cancellationRequestId: '00000000-0000-4000-8000-000000000308',
      cancellationStatus: 'SUBMITTED',
      participantStatus: 'ACTIVE',
    });
    await expect(
      h.service.createAttempt(
        refundId,
        { intendedAmount: '500000', externalReference: 'BANK-REF-301' },
        'refund-payout-pending-guard-01',
        actorId,
        { requestId: 'refund-payout-pending-guard' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' } });
    expect(h.writes.some((write) => write.sql.includes('INSERT INTO refund_payout_attempts'))).toBe(
      false,
    );
  });

  it('rejects an attempt amount that differs from the immutable approved amount', async () => {
    const h = harness();
    await expect(
      h.service.createAttempt(
        refundId,
        { intendedAmount: '499999', externalReference: 'BANK-REF-301' },
        'refund-payout-create-key-0002',
        actorId,
        { requestId: 'refund-payout-302' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_NOT_READY_FOR_PAYOUT' } });
    expect(h.writes.some((write) => write.sql.includes('INSERT INTO refund_payout_attempts'))).toBe(
      false,
    );
  });

  it('creates an idempotent restricted proof intent bound to the exact payout attempt', async () => {
    const h = harness({ refundStatus: 'PROCESSING' });
    const result = await h.service.createProofUploadIntent(
      refundId,
      attemptId,
      {
        originalFilename: 'bank-proof.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
        checksumSha256: 'a'.repeat(64),
      },
      'refund-proof-intent-key-0001',
      actorId,
      { requestId: 'refund-payout-proof-301' },
    );
    expect(result).toMatchObject({
      purpose: 'REFUND_PROOF',
      visibility: 'RESTRICTED',
      uploadMethod: 'PUT',
      uploadUrl: 'https://upload.invalid/target',
    });
    expect(result.mediaAssetId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(result.uploadIntentId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(h.mediaRuntime.issueRefundPayoutAttemptProofUploadTarget).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaAssetId: result.mediaAssetId,
        uploadIntentId: result.uploadIntentId,
        attemptId,
      }),
      actorId,
      { requestId: 'refund-payout-proof-301' },
    );
    expect(
      h.writes.some((write) => write.sql.includes('INSERT INTO media_asset_upload_intents')),
    ).toBe(true);
    expect(h.writes.some((write) => write.sql.includes('INSERT INTO idempotency_records'))).toBe(
      true,
    );
    expect(h.mediaRuntime.issueRefundPayoutAttemptProofUploadTarget).toHaveBeenCalledOnce();
  });

  it('keeps an uncertain payout in PROCESSING and blocks retries', async () => {
    const h = harness({ refundStatus: 'PROCESSING' });
    const result = await h.service.markUnknown(
      refundId,
      attemptId,
      { reason: 'Bank transfer status is not yet verifiable.' },
      'refund-payout-unknown-key-0001',
      actorId,
      { requestId: 'refund-payout-303' },
    );
    expect(result).toMatchObject({ refundId, attemptId, status: 'UNKNOWN' });
    expect(h.writes.some((write) => write.sql.includes("SET status = 'UNKNOWN'"))).toBe(true);
    expect(
      h.writes.some((write) => write.sql.includes("UPDATE refunds SET status = 'APPROVED'")),
    ).toBe(false);
  });

  it('blocks successful payout completion if cancellation approval is no longer valid', async () => {
    const h = harness({
      refundStatus: 'PROCESSING',
      cancellationRequestId: '00000000-0000-4000-8000-000000000308',
      cancellationStatus: 'SUBMITTED',
      participantStatus: 'ACTIVE',
    });
    await expect(
      h.service.completeAttempt(
        refundId,
        attemptId,
        {
          decision: 'SUCCEEDED',
          amount: '500000',
          payoutReference: 'BANK-PAID-301',
          proofUploadIntentId: uploadIntentId,
          paidAt: new Date().toISOString(),
        },
        'refund-payout-pending-complete-01',
        actorId,
        { requestId: 'refund-payout-pending-complete' },
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' } });
    expect(h.writes.some((write) => write.sql.includes('INSERT INTO refund_payouts'))).toBe(false);
  });

  it('records success only with the exact approved amount and a clean restricted proof', async () => {
    const h = harness({ refundStatus: 'PROCESSING' });
    const result = await h.service.completeAttempt(
      refundId,
      attemptId,
      {
        decision: 'SUCCEEDED',
        amount: '500000',
        payoutReference: 'BANK-PAID-301',
        proofUploadIntentId: uploadIntentId,
        paidAt: new Date().toISOString(),
      },
      'refund-payout-complete-key-0001',
      actorId,
      { requestId: 'refund-payout-304' },
    );
    expect(result).toMatchObject({
      refundId,
      attemptId,
      status: 'SUCCEEDED',
      amount: '500000',
      proofMediaAssetId: mediaAssetId,
    });
    expect(h.writes.some((write) => write.sql.includes('INSERT INTO refund_payouts'))).toBe(true);
    expect(h.writes.some((write) => write.sql.includes("SET status = 'SUCCEEDED'"))).toBe(true);
    expect(h.writes.some((write) => write.sql.includes("UPDATE refunds SET status = 'PAID'"))).toBe(
      true,
    );
    expect(h.tx.$queryRawUnsafe).toHaveBeenCalledWith(
      'SELECT status FROM media_asset_upload_intents WHERE id = $1::uuid FOR UPDATE',
      uploadIntentId,
    );
    expect(h.audit.record).toHaveBeenCalledOnce();
    expect(h.outbox.enqueue).toHaveBeenCalledOnce();
  });

  it('allows UNKNOWN success only with external verification and the exact clean proof', async () => {
    const h = harness({ refundStatus: 'PROCESSING', attemptStatus: 'UNKNOWN' });
    const result = await h.service.completeAttempt(
      refundId,
      attemptId,
      {
        decision: 'SUCCEEDED',
        amount: '500000',
        payoutReference: 'BANK-PAID-UNKNOWN-301',
        proofUploadIntentId: uploadIntentId,
        paidAt: new Date().toISOString(),
        verificationReference: 'BANK-STATUS-VERIFIED-301',
      },
      'refund-payout-complete-key-unknown-01',
      actorId,
      { requestId: 'refund-payout-unknown-301' },
    );
    expect(result).toMatchObject({ refundId, attemptId, status: 'SUCCEEDED', amount: '500000' });
    expect(
      h.writes.some((write) =>
        write.sql.includes('external_reference = COALESCE($4::varchar, external_reference)'),
      ),
    ).toBe(true);
  });

  it('requires an external verification reference before finalizing UNKNOWN', async () => {
    const h = harness({ refundStatus: 'PROCESSING', attemptStatus: 'UNKNOWN' });
    await expect(
      h.service.completeAttempt(
        refundId,
        attemptId,
        {
          decision: 'FAILED',
          failureCode: 'BANK_NOT_SENT',
          failureReason: 'Bank confirmed that no transfer was made.',
        },
        'refund-payout-complete-key-0002',
        actorId,
        { requestId: 'refund-payout-305' },
      ),
    ).rejects.toMatchObject({
      response: { code: 'REFUND_PAYOUT_UNKNOWN_REQUIRES_EXTERNAL_VERIFICATION' },
    });
    expect(h.writes.some((write) => write.sql.includes("SET status = 'FAILED'"))).toBe(false);
  });

  it('returns a confirmed failed attempt to APPROVED so a new attempt can be created', async () => {
    const h = harness({ refundStatus: 'PROCESSING' });
    const result = await h.service.completeAttempt(
      refundId,
      attemptId,
      {
        decision: 'FAILED',
        failureCode: 'BANK_REJECTED',
        failureReason: 'Bank rejected the transfer before settlement.',
      },
      'refund-payout-complete-key-0003',
      actorId,
      { requestId: 'refund-payout-306' },
    );
    expect(result).toMatchObject({ refundId, attemptId, status: 'FAILED', retryAllowed: true });
    expect(
      h.writes.some((write) => write.sql.includes("UPDATE refunds SET status = 'APPROVED'")),
    ).toBe(true);
    expect(h.writes.some((write) => write.sql.includes('INSERT INTO refund_payouts'))).toBe(false);
  });
});
