import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../identity-access/audit/audit.service.js';
import type { MediaStorageGateway } from './media-storage.gateway.js';
import { MediaRuntimeService } from './media-runtime.service.js';

const mediaAssetId = '11111111-1111-4111-8111-111111111111';
const actor = '22222222-2222-4222-8222-222222222222';
const ctx = { requestId: 'media-runtime-test' };
const verified = {
  objectVersion: 'provider-version-0007', sizeBytes: 128,
  mimeType: 'image/png', checksumSha256: 'a'.repeat(64),
};

function setup(status = 'AUTHORIZED', purpose = 'CMS_CONTENT', objectVersion: string | null = null) {
  const intent = { id: '33333333-3333-4333-8333-333333333333', status, expires_at: new Date(Date.now() + 60_000), is_expired: false };
  const asset = {
    id: mediaAssetId, storage_key: 'private/quarantine/asset-1', original_filename: 'photo.png',
    mime_type: 'image/png', size_bytes: 128n, checksum: 'a'.repeat(64),
    purpose, visibility: 'PRIVATE', scan_status: 'PENDING_SCAN', storage_object_version: objectVersion,
    storage_delete_reserved_at: null, storage_delete_started_at: null, storage_deleted_at: null,
  };
  const query = vi.fn(async (sql: string) => sql.includes('media_asset_upload_intents') ? [intent] : [asset]);
  const execute = vi.fn(async () => 1);
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute, $executeRaw: vi.fn(async () => 1) };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  const storage = { verifyUploadedObject: vi.fn(async () => verified) } as unknown as MediaStorageGateway;
  return { service: new MediaRuntimeService(prisma, audit, storage), prisma, query, execute, audit, storage };
}

describe('MediaRuntimeService.completeCmsCatalogUpload', () => {
  beforeEach(() => vi.clearAllMocks());

  it('verifies outside the transaction, pins the exact version, and queues scanning', async () => {
    const { service, execute, audit, storage } = setup();
    await expect(service.completeCmsCatalogUpload(mediaAssetId, actor, ctx)).resolves.toEqual({
      mediaAssetId, uploadStatus: 'UPLOADED', scanStatus: 'PENDING_SCAN', replayed: false,
    });

    expect(storage.verifyUploadedObject).toHaveBeenCalledWith({
      storageKey: 'private/quarantine/asset-1', expectedSizeBytes: 128,
      expectedMimeType: 'image/png', expectedChecksumSha256: 'a'.repeat(64),
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[0]?.[0]).toContain('UPDATE media_assets');
    expect(execute.mock.calls[1]?.[0]).toContain("status = 'UPLOADED'");
    expect(execute.mock.calls[2]?.[0]).toContain('media.asset.scan_requested.v1');
    expect(audit.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: 'MEDIA_ASSET_UPLOAD_COMPLETED', entityId: mediaAssetId,
    }));
  });

  it('returns the existing upload idempotently without a second provider call', async () => {
    const { service, storage, execute, audit } = setup('UPLOADED', 'CMS_CONTENT', verified.objectVersion);
    await expect(service.completeCmsCatalogUpload(mediaAssetId, actor, ctx)).resolves.toMatchObject({
      uploadStatus: 'UPLOADED', replayed: true,
    });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects financial-purpose assets from the CMS/Catalog completion path', async () => {
    const { service, storage, execute } = setup('AUTHORIZED', 'REFUND_PROOF');
    await expect(service.completeCmsCatalogUpload(mediaAssetId, actor, ctx))
      .rejects.toMatchObject({ response: { code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' } });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects assets reserved for deletion before provider verification', async () => {
    const { service, storage, execute, query } = setup();
    const assetQuery = query.mockImplementation(async (sql: string) => {
      if (sql.includes('media_asset_upload_intents')) {
        return [{ id: '33333333-3333-4333-8333-333333333333', status: 'AUTHORIZED', expires_at: new Date(Date.now() + 60_000), is_expired: false }];
      }
      return [{
        id: mediaAssetId, storage_key: 'private/quarantine/asset-1', original_filename: 'photo.png',
        mime_type: 'image/png', size_bytes: 128n, checksum: 'a'.repeat(64),
        purpose: 'CMS_CONTENT', visibility: 'PRIVATE', scan_status: 'PENDING_SCAN',
        storage_object_version: null, storage_delete_reserved_at: new Date(),
        storage_delete_started_at: null, storage_deleted_at: null,
      }];
    });
    void assetQuery;
    await expect(service.completeCmsCatalogUpload(mediaAssetId, actor, ctx))
      .rejects.toMatchObject({ response: { code: 'MEDIA_ASSET_STORAGE_DELETION_RESERVED' } });
    expect(storage.verifyUploadedObject).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('does not persist completion if storage verification fails', async () => {
    const { service, storage, execute } = setup();
    vi.mocked(storage.verifyUploadedObject).mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(service.completeCmsCatalogUpload(mediaAssetId, actor, ctx)).rejects.toThrow('storage unavailable');
    expect(execute).not.toHaveBeenCalled();
  });
});
