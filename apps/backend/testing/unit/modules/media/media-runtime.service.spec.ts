import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import type { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';
import { MediaRuntimeService } from '../../../../src/modules/media/media-runtime.service.js';

const mediaAssetId = '11111111-1111-4111-8111-111111111111';
const actor = '22222222-2222-4222-8222-222222222222';
const ctx = { requestId: 'media-runtime-test' };
const verified = {
  objectVersion: 'provider-version-0007',
  sizeBytes: 128,
  mimeType: 'image/png',
  checksumSha256: 'a'.repeat(64),
};

function setup(
  status = 'AUTHORIZED',
  purpose = 'CMS_CONTENT',
  objectVersion: string | null = null,
  deletionReserved = false,
  visibility = 'PRIVATE',
  exceptionId: string | null = null,
  createdBy = actor,
  paymentAttemptId: string | null = null,
) {
  const intent = {
    id: '33333333-3333-4333-8333-333333333333',
    status,
    expires_at: new Date(Date.now() + 60_000),
    is_expired: false,
    refund_payout_exception_id: exceptionId,
    payment_exception_return_payout_attempt_id: paymentAttemptId,
    created_by_user_id: createdBy,
  };
  const asset = {
    id: mediaAssetId,
    storage_key: 'private/quarantine/asset-1',
    original_filename: 'photo.png',
    mime_type: 'image/png',
    size_bytes: 128n,
    checksum: 'a'.repeat(64),
    purpose,
    visibility,
    scan_status: 'PENDING_SCAN',
    storage_object_version: objectVersion,
    storage_delete_reserved_at: deletionReserved ? new Date() : null,
    storage_delete_started_at: null,
    storage_deleted_at: null,
  };
  const query = vi.fn(async (sql: string) =>
    sql.includes('media_asset_upload_intents') ? [intent] : [asset],
  );
  const execute = vi.fn(async (sql: string, ...values: unknown[]) => {
    void sql;
    void values;
    return 1;
  });
  const tx = {
    $queryRawUnsafe: query,
    $executeRawUnsafe: execute,
    $executeRaw: vi.fn(async () => 1),
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  const storage = {
    verifyUploadedObject: vi.fn(async () => verified),
    createUploadTarget: vi.fn(async () => uploadTarget),
  } as unknown as MediaStorageGateway;
  return {
    service: new MediaRuntimeService(prisma, audit, storage),
    prisma,
    query,
    execute,
    audit,
    storage,
  };
}

const uploadInput = {
  originalFilename: 'photo.png',
  mimeType: 'image/png',
  sizeBytes: 128,
  checksumSha256: 'a'.repeat(64),
};
const uploadTarget = {
  method: 'PUT' as const,
  url: 'https://storage.example.invalid/upload/one',
  headers: { 'content-type': 'image/png' },
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
};

function setupCreation(replay = false, storedHash?: string) {
  const expiresAt = new Date(Date.now() + 15 * 60_000);
  const requestHash = createHash('sha256')
    .update(
      JSON.stringify({
        actor,
        purpose: 'CMS_CONTENT',
        visibility: 'PRIVATE',
        ...uploadInput,
      }),
    )
    .digest('hex');
  const intent = {
    id: '33333333-3333-4333-8333-333333333333',
    status: 'AUTHORIZED',
    expires_at: expiresAt,
    is_expired: false,
  };
  const asset = {
    id: mediaAssetId,
    storage_key: 'private/quarantine/cms_content/' + mediaAssetId,
    original_filename: 'photo.png',
    mime_type: 'image/png',
    size_bytes: 128n,
    checksum: 'a'.repeat(64),
    purpose: 'CMS_CONTENT',
    visibility: 'PRIVATE',
    scan_status: 'PENDING_SCAN',
    storage_object_version: null,
    storage_delete_reserved_at: null,
    storage_delete_started_at: null,
    storage_deleted_at: null,
  };
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('INSERT INTO idempotency_records'))
      return replay ? [] : [{ id: 'idempotency-row' }];
    if (sql.includes('SELECT request_hash'))
      return [
        {
          request_hash: storedHash ?? requestHash,
          response_reference: mediaAssetId,
          is_expired: false,
        },
      ];
    if (sql.includes('INSERT INTO media_asset_upload_intents')) return [intent];
    if (sql.includes('FROM media_asset_upload_intents')) return [intent];
    if (sql.includes('FROM media_assets')) return [asset];
    return [];
  });
  const execute = vi.fn(async (sql: string, ...values: unknown[]) => {
    void sql;
    void values;
    return 1;
  });
  const tx = {
    $queryRawUnsafe: query,
    $executeRawUnsafe: execute,
    $executeRaw: vi.fn(async () => 1),
  };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  const storage = {
    createUploadTarget: vi.fn(async () => uploadTarget),
    verifyUploadedObject: vi.fn(async () => verified),
  } as unknown as MediaStorageGateway;
  return {
    service: new MediaRuntimeService(prisma, audit, storage),
    prisma,
    query,
    execute,
    audit,
    storage,
    requestHash,
  };
}

describe('MediaRuntimeService.createCmsUploadIntent', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a private CMS asset, intent, audit and Outbox before issuing a create-only target', async () => {
    const { service, execute, audit, storage } = setupCreation();
    const result = await service.createCmsUploadIntent(uploadInput, actor, 'cms-upload-001', ctx);

    expect(result.mediaAssetId).toEqual(expect.any(String));
    expect(result.uploadIntentId).toEqual(expect.any(String));
    expect(result.uploadTarget.method).toBe(uploadTarget.method);
    expect(result.uploadTarget.url).toBe(uploadTarget.url);
    expect(result.uploadTarget.headers).toEqual(uploadTarget.headers);
    expect(result.uploadExpiresAt).toBe(uploadTarget.expiresAt);
    expect(result.replayed).toBe(false);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute.mock.calls[0]?.[0]).toContain('INSERT INTO media_assets');
    expect(execute.mock.calls[1]?.[0]).toContain('media.asset.upload_authorized.v1');
    expect(storage.createUploadTarget).toHaveBeenCalledWith({
      storageKey: 'private/quarantine/cms_content/' + result.mediaAssetId,
      mimeType: 'image/png',
      sizeBytes: 128,
      checksumSha256: 'a'.repeat(64),
      expiresAt: expect.any(String),
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_UPLOAD_AUTHORIZED',
        entityId: result.mediaAssetId,
      }),
    );
  });

  it('returns the same logical intent for a same-payload idempotency replay', async () => {
    const { service, execute, audit, storage } = setupCreation(true);
    const result = await service.createCmsUploadIntent(uploadInput, actor, 'cms-upload-001', ctx);

    expect(result).toMatchObject({ mediaAssetId, replayed: true, uploadTarget });
    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
    expect(storage.createUploadTarget).toHaveBeenCalledOnce();
  });

  it('rejects a different payload under the same idempotency key', async () => {
    const { service, storage } = setupCreation(true, 'f'.repeat(64));
    await expect(
      service.createCmsUploadIntent(uploadInput, actor, 'cms-upload-001', ctx),
    ).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_CONFLICT' } });
    expect(storage.createUploadTarget).not.toHaveBeenCalled();
  });

  it('revokes a newly committed intent and queues a cleanup candidate when target issuance fails', async () => {
    const { service, execute, audit, storage } = setupCreation();
    vi.mocked(storage.createUploadTarget).mockRejectedValueOnce(new Error('storage unavailable'));

    await expect(
      service.createCmsUploadIntent(uploadInput, actor, 'cms-upload-failed', ctx),
    ).rejects.toThrow('storage unavailable');
    expect(execute.mock.calls[2]?.[0]).toContain("status = 'REVOKED'");
    expect(execute.mock.calls[3]?.[0]).toContain('media.asset.cleanup_candidate.requested.v1');
    expect(audit.record).toHaveBeenCalledTimes(2);
  });

  it('does not accept unsupported MIME types or caller-controlled visibility', async () => {
    const { service, prisma, storage } = setupCreation();
    await expect(
      service.createCmsUploadIntent(
        {
          ...uploadInput,
          mimeType: 'application/pdf',
        },
        actor,
        'cms-upload-002',
        ctx,
      ),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_MIME_TYPE_NOT_ALLOWED' },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(storage.createUploadTarget).not.toHaveBeenCalled();
  });
});

describe('MediaRuntimeService.issueRefundPayoutExceptionProofUploadTarget', () => {
  beforeEach(() => vi.clearAllMocks());

  it('revalidates the exact exception binding and delegates create-only target issuance', async () => {
    const exceptionId = '77777777-7777-4777-8777-777777777777';
    const { service, storage } = setup(
      'AUTHORIZED',
      'REFUND_PROOF',
      null,
      false,
      'RESTRICTED',
      exceptionId,
    );
    await expect(
      service.issueRefundPayoutExceptionProofUploadTarget(
        {
          mediaAssetId,
          uploadIntentId: '33333333-3333-4333-8333-333333333333',
          exceptionId,
          storageKey: 'private/quarantine/asset-1',
          mimeType: 'image/png',
          sizeBytes: 128,
          checksumSha256: 'a'.repeat(64),
        },
        actor,
        ctx,
      ),
    ).resolves.toEqual(uploadTarget);
    expect(storage.createUploadTarget).toHaveBeenCalledWith({
      storageKey: 'private/quarantine/asset-1',
      mimeType: 'image/png',
      sizeBytes: 128,
      checksumSha256: 'a'.repeat(64),
      expiresAt: expect.any(String),
    });
  });

  it('revokes the exact authorized intent and queues cleanup when provider target issuance fails', async () => {
    const exceptionId = '77777777-7777-4777-8777-777777777777';
    const { service, storage, execute, audit } = setup(
      'AUTHORIZED',
      'REFUND_PROOF',
      null,
      false,
      'RESTRICTED',
      exceptionId,
    );
    vi.mocked(storage.createUploadTarget).mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(
      service.issueRefundPayoutExceptionProofUploadTarget(
        {
          mediaAssetId,
          uploadIntentId: '33333333-3333-4333-8333-333333333333',
          exceptionId,
          storageKey: 'private/quarantine/asset-1',
          mimeType: 'image/png',
          sizeBytes: 128,
          checksumSha256: 'a'.repeat(64),
        },
        actor,
        ctx,
      ),
    ).rejects.toThrow('storage unavailable');
    expect(execute.mock.calls[0]?.[0]).toContain("status = 'REVOKED'");
    expect(execute.mock.calls[1]?.[0]).toContain('media.asset.cleanup_candidate.requested.v1');
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_UPLOAD_TARGET_FAILED',
        entityId: mediaAssetId,
      }),
    );
  });

  it('rejects an exception mismatch before calling the storage provider', async () => {
    const { service, storage } = setup(
      'AUTHORIZED',
      'REFUND_PROOF',
      null,
      false,
      'RESTRICTED',
      '88888888-8888-4888-8888-888888888888',
    );
    await expect(
      service.issueRefundPayoutExceptionProofUploadTarget(
        {
          mediaAssetId,
          uploadIntentId: '33333333-3333-4333-8333-333333333333',
          exceptionId: '77777777-7777-4777-8777-777777777777',
          storageKey: 'private/quarantine/asset-1',
          mimeType: 'image/png',
          sizeBytes: 128,
          checksumSha256: 'a'.repeat(64),
        },
        actor,
        ctx,
      ),
    ).rejects.toMatchObject({ response: { code: 'REFUND_PROOF_UPLOAD_INTENT_NOT_ISSUABLE' } });
    expect(storage.createUploadTarget).not.toHaveBeenCalled();
  });
});

describe('MediaRuntimeService payment exception return proof', () => {
  beforeEach(() => vi.clearAllMocks());

  it('issues an upload target only for the exact restricted return payout attempt intent', async () => {
    const attemptId = '77777777-7777-4777-8777-777777777777';
    const { service, storage } = setup(
      'AUTHORIZED',
      'REFUND_PROOF',
      null,
      false,
      'RESTRICTED',
      null,
      actor,
      attemptId,
    );

    await expect(
      service.issuePaymentExceptionReturnPayoutProofUploadTarget(
        {
          mediaAssetId,
          uploadIntentId: '33333333-3333-4333-8333-333333333333',
          attemptId,
          storageKey: 'private/quarantine/asset-1',
          mimeType: 'image/png',
          sizeBytes: 128,
          checksumSha256: 'a'.repeat(64),
        },
        actor,
        ctx,
      ),
    ).resolves.toEqual(uploadTarget);

    expect(storage.createUploadTarget).toHaveBeenCalledWith(
      expect.objectContaining({
        storageKey: 'private/quarantine/asset-1',
        mimeType: 'image/png',
      }),
    );
  });

  it('completes a return payout proof through the shared scanner pipeline', async () => {
    const attemptId = '77777777-7777-4777-8777-777777777777';
    const { service, storage, execute } = setup(
      'AUTHORIZED',
      'REFUND_PROOF',
      null,
      false,
      'RESTRICTED',
      null,
      actor,
      attemptId,
    );

    await expect(
      service.completePaymentExceptionReturnPayoutProofUpload(mediaAssetId, attemptId, actor, ctx),
    ).resolves.toEqual({
      mediaAssetId,
      uploadStatus: 'UPLOADED',
      scanStatus: 'PENDING_SCAN',
      replayed: false,
    });

    expect(storage.verifyUploadedObject).toHaveBeenCalledWith({
      storageKey: 'private/quarantine/asset-1',
      expectedSizeBytes: 128,
      expectedMimeType: 'image/png',
      expectedChecksumSha256: 'a'.repeat(64),
    });
    expect(execute).toHaveBeenCalledTimes(3);
  });
});

describe('MediaRuntimeService.completeCmsUpload', () => {
  beforeEach(() => vi.clearAllMocks());

  it('verifies outside the transaction, pins the exact version, and queues scanning', async () => {
    const { service, execute, audit, storage } = setup();
    await expect(service.completeCmsUpload(mediaAssetId, actor, ctx)).resolves.toEqual({
      mediaAssetId,
      uploadStatus: 'UPLOADED',
      scanStatus: 'PENDING_SCAN',
      replayed: false,
    });

    expect(storage.verifyUploadedObject).toHaveBeenCalledWith({
      storageKey: 'private/quarantine/asset-1',
      expectedSizeBytes: 128,
      expectedMimeType: 'image/png',
      expectedChecksumSha256: 'a'.repeat(64),
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[0]?.[0]).toContain('UPDATE media_assets');
    expect(execute.mock.calls[1]?.[0]).toContain("status = 'UPLOADED'");
    expect(execute.mock.calls[2]?.[0]).toContain('media.asset.scan_requested.v1');
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_UPLOAD_COMPLETED',
        entityId: mediaAssetId,
      }),
    );
  });

  it('returns the existing upload idempotently without a second provider call', async () => {
    const { service, storage, execute, audit } = setup(
      'UPLOADED',
      'CMS_CONTENT',
      verified.objectVersion,
    );
    await expect(service.completeCmsUpload(mediaAssetId, actor, ctx)).resolves.toMatchObject({
      uploadStatus: 'UPLOADED',
      replayed: true,
    });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects a Catalog asset on the CMS completion route', async () => {
    const { service, storage } = setup('AUTHORIZED', 'CATALOG_CONTENT');
    await expect(service.completeCmsUpload(mediaAssetId, actor, ctx)).rejects.toMatchObject({
      response: { code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' },
    });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
  });

  it('rejects completion by an actor other than the upload-intent creator', async () => {
    const otherActor = '99999999-9999-4999-8999-999999999999';
    const { service, storage } = setup(
      'AUTHORIZED',
      'CMS_CONTENT',
      null,
      false,
      'PRIVATE',
      null,
      otherActor,
    );
    await expect(service.completeCmsUpload(mediaAssetId, actor, ctx)).rejects.toMatchObject({
      response: { code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' },
    });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
  });

  it('completes a Catalog upload only through the Catalog-specific method', async () => {
    const { service, storage } = setup('AUTHORIZED', 'CATALOG_CONTENT');
    await expect(service.completeCatalogUpload(mediaAssetId, actor, ctx)).resolves.toMatchObject({
      uploadStatus: 'UPLOADED',
      replayed: false,
    });
    expect(storage.verifyUploadedObject).toHaveBeenCalledOnce();
  });

  it('rejects financial-purpose assets from the CMS/Catalog completion path', async () => {
    const { service, storage, execute } = setup('AUTHORIZED', 'REFUND_PROOF');
    await expect(service.completeCmsUpload(mediaAssetId, actor, ctx)).rejects.toMatchObject({
      response: { code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' },
    });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('completes a restricted refund proof through the shared pinned-version and scan lifecycle', async () => {
    const { service, execute, audit, storage } = setup(
      'AUTHORIZED',
      'REFUND_PROOF',
      null,
      false,
      'RESTRICTED',
      '77777777-7777-4777-8777-777777777777',
    );
    await expect(
      service.completeRefundPayoutExceptionProofUpload(
        mediaAssetId,
        '77777777-7777-4777-8777-777777777777',
        actor,
        ctx,
      ),
    ).resolves.toEqual({
      mediaAssetId,
      uploadStatus: 'UPLOADED',
      scanStatus: 'PENDING_SCAN',
      replayed: false,
    });
    expect(storage.verifyUploadedObject).toHaveBeenCalledWith({
      storageKey: 'private/quarantine/asset-1',
      expectedSizeBytes: 128,
      expectedMimeType: 'image/png',
      expectedChecksumSha256: 'a'.repeat(64),
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[1]?.[0]).toContain("status = 'UPLOADED'");
    expect(execute.mock.calls[2]?.[0]).toContain('media.asset.scan_requested.v1');
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_UPLOAD_COMPLETED',
        entityId: mediaAssetId,
      }),
    );
  });

  it('rejects a refund proof associated with a different exception before storage verification', async () => {
    const { service, storage } = setup(
      'AUTHORIZED',
      'REFUND_PROOF',
      null,
      false,
      'RESTRICTED',
      '88888888-8888-4888-8888-888888888888',
    );
    await expect(
      service.completeRefundPayoutExceptionProofUpload(
        mediaAssetId,
        '77777777-7777-4777-8777-777777777777',
        actor,
        ctx,
      ),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' } });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
  });

  it('rejects assets reserved for deletion before provider verification', async () => {
    const { service, storage, execute } = setup('AUTHORIZED', 'CMS_CONTENT', null, true);
    await expect(service.completeCmsUpload(mediaAssetId, actor, ctx)).rejects.toMatchObject({
      response: { code: 'MEDIA_ASSET_STORAGE_DELETION_RESERVED' },
    });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('does not persist completion if storage verification fails', async () => {
    const { service, storage, execute } = setup();
    vi.mocked(storage.verifyUploadedObject).mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(service.completeCmsUpload(mediaAssetId, actor, ctx)).rejects.toThrow(
      'storage unavailable',
    );
    expect(execute).not.toHaveBeenCalled();
  });
});
