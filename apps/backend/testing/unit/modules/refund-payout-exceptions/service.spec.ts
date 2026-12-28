import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import type { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';
import { RefundPayoutExceptionsService } from '../../../../src/modules/refund-payout-exceptions/refund-payout-exceptions.service.js';

const refundId = '11111111-1111-4111-8111-111111111111';
const attemptId = '22222222-2222-4222-8222-222222222222';
const exceptionId = '33333333-3333-4333-8333-333333333333';
const intentId = '44444444-4444-4444-8444-444444444444';
const assetId = '55555555-5555-4555-8555-555555555555';
const actorId = '66666666-6666-4666-8666-666666666666';
const context = { requestId: 'm3b2-test-request' };

const exception = {
  id: exceptionId,
  refund_id: refundId,
  payout_attempt_id: attemptId,
  external_provider: 'BANK_X',
  settlement_account_reference: 'SETTLEMENT-1',
  external_transfer_reference: 'TRANSFER-1',
  amount: '100.00',
  currency: 'IDR',
  transferred_at: new Date('2026-12-12T10:00:00.000Z'),
  proof_media_asset_id: null,
  status: 'PENDING_REVIEW',
  reason: 'Verified additional bank transfer',
  recorded_by_user_id: actorId,
  verified_by_user_id: null,
  verified_at: null,
  created_at: new Date('2026-12-12T10:01:00.000Z'),
};

function setup(queryHandler: (sql: string) => unknown[] = () => []) {
  const query = vi.fn(async (sql: string) => queryHandler(sql));
  const execute = vi.fn<(...args: [string, ...unknown[]]) => Promise<number>>(async () => 1);
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    $queryRawUnsafe: query,
    $executeRawUnsafe: execute,
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  const mediaRuntime = {
    issueRefundPayoutExceptionProofUploadTarget: vi.fn(async () => ({
      url: 'https://private-upload.example/opaque',
      headers: { 'content-type': 'image/png' },
      expiresAt: '2026-12-12T10:15:00.000Z',
    })),
    completeRefundPayoutExceptionProofUpload: vi.fn(async (mediaAssetId: string) => ({
      mediaAssetId,
      uploadStatus: 'UPLOADED' as const,
      scanStatus: 'PENDING_SCAN',
      replayed: false,
    })),
  };
  const storage = {
    createUploadTarget: vi.fn(async () => ({
      url: 'https://private-upload.example/opaque',
      headers: { 'content-type': 'image/png' },
      expiresAt: '2026-12-12T10:15:00.000Z',
    })),
    createVersionedReadTarget: vi.fn(async () => ({
      url: 'https://private-read.example/opaque',
      expiresAt: '2026-12-12T10:02:00.000Z',
      objectVersion: 'proof-version-9',
    })),
  } as unknown as MediaStorageGateway;
  return {
    service: new RefundPayoutExceptionsService(prisma, audit, storage, mediaRuntime as never),
    prisma,
    audit,
    storage,
    mediaRuntime,
    query,
    execute,
  };
}

describe('RefundPayoutExceptionsService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('records a pending exception only for an UNKNOWN attempt on an already-PAID Refund', async () => {
    const { service, query, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-record' }];
      if (sql.includes('FROM refunds') && sql.includes('FOR UPDATE')) {
        return [{ id: refundId, status: 'PAID', currency: 'IDR', approved_amount: '100.00' }];
      }
      if (sql.includes('FROM refund_payouts'))
        return [
          {
            id: 'payout-id',
            amount: '100.00',
            currency: 'IDR',
            paid_at: new Date('2026-12-12T09:00:00.000Z'),
          },
        ];
      if (sql.includes('FROM refund_payout_attempts')) {
        return [
          {
            id: attemptId,
            refund_id: refundId,
            intended_amount: '100.00',
            currency: 'IDR',
            status: 'UNKNOWN',
            payout_id: null,
            external_reference: 'attempt-ref',
          },
        ];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const result = await service.create(
      refundId,
      {
        payoutAttemptId: attemptId,
        externalProvider: 'bank_x',
        settlementAccountReference: 'SETTLEMENT-1',
        externalTransferReference: 'TRANSFER-1',
        amount: '100',
        transferredAt: '2026-12-12T10:00:00.000Z',
        reason: 'Verified additional bank transfer',
      },
      'create-m3b2-1',
      actorId,
      context,
    );

    expect(result).toMatchObject({
      id: expect.any(String),
      refundId,
      payoutAttemptId: attemptId,
      status: 'PENDING_REVIEW',
    });
    expect(query).toHaveBeenCalled();
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'REFUND_PAYOUT_EXCEPTION_RECORDED' }),
    );
  });

  it('rejects a duplicate transfer claim when the Refund is not PAID', async () => {
    const { service } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-record' }];
      if (sql.includes('FROM refunds') && sql.includes('FOR UPDATE')) {
        return [{ id: refundId, status: 'PROCESSING', currency: 'IDR', approved_amount: '100.00' }];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
    await expect(
      service.create(
        refundId,
        {
          payoutAttemptId: attemptId,
          externalProvider: 'BANK_X',
          settlementAccountReference: 'SETTLEMENT-1',
          externalTransferReference: 'TRANSFER-1',
          amount: '100',
          transferredAt: '2026-12-12T10:00:00.000Z',
          reason: 'Verified additional bank transfer',
        },
        'create-m3b2-2',
        actorId,
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_NOT_PAID' } });
  });

  it('claims only a clean restricted proof and atomically marks the attempt EXTERNAL_DUPLICATE', async () => {
    const verified = {
      ...exception,
      status: 'VERIFIED',
      proof_media_asset_id: assetId,
      verified_by_user_id: actorId,
      verified_at: new Date('2026-12-12T10:02:00.000Z'),
    };
    const { service, query, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-record' }];
      if (sql.includes('SELECT payout_attempt_id FROM refund_payout_exceptions'))
        return [{ payout_attempt_id: attemptId }];
      if (sql.includes('FROM refunds') && sql.includes('FOR UPDATE'))
        return [{ id: refundId, status: 'PAID', currency: 'IDR', approved_amount: '100.00' }];
      if (sql.includes('FROM refund_payout_attempts') && sql.includes('FOR UPDATE')) {
        return [
          {
            id: attemptId,
            refund_id: refundId,
            intended_amount: '100.00',
            currency: 'IDR',
            status: 'UNKNOWN',
            payout_id: null,
            external_reference: 'attempt-ref',
          },
        ];
      }
      if (sql.includes('FROM refund_payout_exceptions') && sql.includes('FOR UPDATE'))
        return [exception];
      if (sql.includes('FROM media_asset_upload_intents')) {
        return [
          {
            id: intentId,
            media_asset_id: assetId,
            purpose: 'REFUND_PROOF',
            status: 'UPLOADED',
            expires_at: new Date(Date.now() + 60_000),
          },
        ];
      }
      if (sql.includes('FROM media_assets')) {
        return [
          {
            id: assetId,
            storage_key: 'private/refund-proofs/opaque',
            purpose: 'REFUND_PROOF',
            visibility: 'RESTRICTED',
            scan_status: 'CLEAN',
          },
        ];
      }
      if (sql.includes('SELECT * FROM refund_payout_exceptions')) return [verified];
      throw new Error(`Unexpected query: ${sql}`);
    });

    const result = await service.decide(
      refundId,
      exceptionId,
      'VERIFIED',
      {
        proofUploadIntentId: intentId,
        verificationReference: 'BANK-STATEMENT-LINE-9',
        reason: 'Bank statement confirms duplicate transfer',
      },
      'verify-m3b2-1',
      actorId,
      context,
    );

    expect(result).toMatchObject({
      id: exceptionId,
      status: 'VERIFIED',
      proofMediaAssetId: assetId,
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'REFUND_PAYOUT_EXCEPTION_VERIFIED' }),
    );
    expect(query.mock.calls.some(([sql]) => sql.includes('FOR UPDATE'))).toBe(true);
    const proofIntentQuery =
      query.mock.calls.find(([sql]) => sql.includes('FROM media_asset_upload_intents'))?.[0] ?? '';
    expect(proofIntentQuery).not.toContain('expires_at > NOW()');
  });

  it('rejects PDF proof uploads because the configured storage and scanner pipeline supports images only', async () => {
    const { service } = setup(() => []);
    await expect(
      service.createProofUploadIntent(
        refundId,
        exceptionId,
        {
          originalFilename: 'bank-proof.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          checksumSha256: 'a'.repeat(64),
        },
        actorId,
        context,
      ),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_REFUND_PROOF_FILE_METADATA' },
    });
  });

  it('creates a private restricted proof upload intent and returns only the gateway target', async () => {
    const { service, query, execute, audit, mediaRuntime } = setup((sql) => {
      if (sql.includes('SELECT id FROM refunds')) return [{ id: refundId }];
      if (sql.includes('SELECT id FROM refund_payout_exceptions')) return [{ id: exceptionId }];
      if (sql.includes('SELECT * FROM refund_payout_exceptions')) return [exception];
      if (sql.includes('FROM media_asset_upload_intents')) return [];
      throw new Error(`Unexpected query: ${sql}`);
    });
    const result = await service.createProofUploadIntent(
      refundId,
      exceptionId,
      {
        originalFilename: 'bank-proof.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
        checksumSha256: 'a'.repeat(64),
      },
      actorId,
      context,
    );

    expect(result).toMatchObject({
      uploadIntentId: expect.any(String),
      mediaAssetId: expect.any(String),
      purpose: 'REFUND_PROOF',
      visibility: 'RESTRICTED',
      uploadUrl: 'https://private-upload.example/opaque',
    });
    expect(mediaRuntime.issueRefundPayoutExceptionProofUploadTarget).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaAssetId: expect.any(String),
        uploadIntentId: expect.any(String),
        exceptionId,
        storageKey: expect.stringContaining('private/quarantine/refund_proof/'),
        mimeType: 'image/png',
        sizeBytes: 1024,
        checksumSha256: 'a'.repeat(64),
      }),
      actorId,
      context,
    );
    expect(execute).toHaveBeenCalledTimes(3);
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'REFUND_PAYOUT_EXCEPTION_PROOF_INTENT_CREATED' }),
    );
    expect(query.mock.calls.some(([sql]) => sql.includes('refund_payout_exception_id'))).toBe(true);
  });

  it('completes only the proof intent bound to the pending exception through shared MediaRuntimeService', async () => {
    const { service, query, mediaRuntime } = setup((sql) => {
      if (sql.includes('SELECT id FROM refunds')) return [{ id: refundId }];
      if (sql.includes('SELECT id FROM refund_payout_exceptions') && !sql.includes('FOR UPDATE'))
        return [{ id: exceptionId }];
      if (sql.includes('SELECT id, status, proof_media_asset_id')) {
        return [{ id: exceptionId, status: 'PENDING_REVIEW', proof_media_asset_id: null }];
      }
      if (sql.includes('SELECT media_asset_id FROM media_asset_upload_intents'))
        return [{ media_asset_id: assetId }];
      throw new Error(`Unexpected query: ${sql}`);
    });
    const result = await service.completeProofUpload(
      refundId,
      exceptionId,
      intentId,
      actorId,
      context,
    );
    expect(result).toMatchObject({ mediaAssetId: assetId, uploadStatus: 'UPLOADED' });
    expect(mediaRuntime.completeRefundPayoutExceptionProofUpload).toHaveBeenCalledWith(
      assetId,
      exceptionId,
      actorId,
      context,
    );
    expect(query.mock.calls.some(([sql]) => sql.includes('refund_payout_exception_id'))).toBe(true);
  });

  it('returns a short-lived private proof target only after the read is audited', async () => {
    const { service, storage, audit } = setup((sql) => {
      if (sql.includes('SELECT id FROM refunds')) return [{ id: refundId }];
      if (sql.includes('SELECT id FROM refund_payout_exceptions')) return [{ id: exceptionId }];
      if (sql.includes('SELECT e.id, e.status'))
        return [
          {
            id: exceptionId,
            status: 'VERIFIED',
            proof_media_asset_id: assetId,
            storage_key: 'private/refund-proofs/opaque',
            storage_object_version: 'proof-version-9',
            purpose: 'REFUND_PROOF',
            visibility: 'RESTRICTED',
            scan_status: 'CLEAN',
          },
        ];
      if (sql.includes('SELECT e.status'))
        return [
          {
            status: 'VERIFIED',
            proof_media_asset_id: assetId,
            storage_key: 'private/refund-proofs/opaque',
            storage_object_version: 'proof-version-9',
          },
        ];
      throw new Error(`Unexpected query: ${sql}`);
    });
    const result = await service.proof(
      refundId,
      exceptionId,
      'Finance audit evidence review',
      actorId,
      context,
    );
    expect(result).toMatchObject({
      url: 'https://private-read.example/opaque',
      purpose: 'REFUND_PROOF',
    });
    expect(storage.createVersionedReadTarget).toHaveBeenCalledWith(
      expect.objectContaining({
        storageKey: 'private/refund-proofs/opaque',
        objectVersion: 'proof-version-9',
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'REFUND_PAYOUT_EXCEPTION_PROOF_READ' }),
    );
  });

  it('rejects a claimed duplicate and closes the UNKNOWN attempt as FAILED', async () => {
    const rejected = {
      ...exception,
      status: 'REJECTED',
      proof_media_asset_id: assetId,
      verified_by_user_id: actorId,
      verified_at: new Date('2026-12-12T10:02:00.000Z'),
    };
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-record' }];
      if (sql.includes('SELECT payout_attempt_id FROM refund_payout_exceptions'))
        return [{ payout_attempt_id: attemptId }];
      if (sql.includes('FROM refunds') && sql.includes('FOR UPDATE'))
        return [{ id: refundId, status: 'PAID', currency: 'IDR', approved_amount: '100.00' }];
      if (sql.includes('FROM refund_payout_attempts') && sql.includes('FOR UPDATE')) {
        return [
          {
            id: attemptId,
            refund_id: refundId,
            intended_amount: '100.00',
            currency: 'IDR',
            status: 'UNKNOWN',
            payout_id: null,
            external_reference: 'attempt-ref',
          },
        ];
      }
      if (sql.includes('FROM refund_payout_exceptions') && sql.includes('FOR UPDATE'))
        return [exception];
      if (sql.includes('FROM media_asset_upload_intents')) {
        return [
          {
            id: intentId,
            media_asset_id: assetId,
            purpose: 'REFUND_PROOF',
            status: 'UPLOADED',
            expires_at: new Date(Date.now() + 60_000),
          },
        ];
      }
      if (sql.includes('FROM media_assets')) {
        return [
          {
            id: assetId,
            storage_key: 'private/refund-proofs/opaque',
            purpose: 'REFUND_PROOF',
            visibility: 'RESTRICTED',
            scan_status: 'CLEAN',
          },
        ];
      }
      if (sql.includes('SELECT * FROM refund_payout_exceptions')) return [rejected];
      throw new Error(`Unexpected query: ${sql}`);
    });
    const result = await service.decide(
      refundId,
      exceptionId,
      'REJECTED',
      {
        proofUploadIntentId: intentId,
        reason: 'Bank evidence did not confirm a second transfer',
      },
      'reject-m3b2-1',
      actorId,
      context,
    );

    expect(result).toMatchObject({
      id: exceptionId,
      status: 'REJECTED',
      proofMediaAssetId: assetId,
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[2]?.[0]).toContain("status = 'FAILED'");
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'REFUND_PAYOUT_EXCEPTION_REJECTED' }),
    );
  });

  it('lists masked metadata and writes an AuditEvent', async () => {
    const { service, query, audit } = setup((sql) => {
      if (sql.includes('SELECT id FROM refunds')) return [{ id: refundId }];
      if (sql.includes('SELECT id, refund_id'))
        return [
          {
            id: exceptionId,
            refundId,
            settlementAccountReference: '****T123',
            externalTransferReference: '****F456',
            status: 'PENDING_REVIEW',
          },
        ];
      throw new Error(`Unexpected query: ${sql}`);
    });
    const result = await service.list(refundId, 50, 0, actorId, context);
    expect(result).toHaveLength(1);
    const listQuery = query.mock.calls.find(([sql]) =>
      sql.includes('settlement_account_reference'),
    );
    expect(listQuery?.[0]).toContain("'****' || RIGHT");
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'REFUND_PAYOUT_EXCEPTION_LIST_READ',
        metadata: expect.objectContaining({ masked: true }),
      }),
    );
  });
});
