import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { MediaImageProcessingGateway } from '../../../../src/modules/media/media-image-processing.gateway.js';
import type { SafeImageVariant } from '../../../../src/modules/media/media-image-processing.gateway.js';
import { MediaVariantDatabase } from '../../../../src/modules/media/media-variant.database.js';
import { MediaVariantWorker } from '../../../../src/modules/media/media-variant.worker.js';

const assetId = '11111111-1111-4111-8111-111111111111';
const message = {
  id: '22222222-2222-4222-8222-222222222222',
  aggregate_id: assetId,
  payload: { mediaAssetId: assetId, fromStatus: 'PENDING_SCAN', toStatus: 'CLEAN' },
  attempt_count: 1,
};
const source = {
  id: assetId,
  storage_key: 'private/quarantine/cms_content/asset-1',
  storage_object_version: 'source-v9',
  mime_type: 'image/jpeg',
  size_bytes: 2048n,
  checksum: 'a'.repeat(64),
  purpose: 'CMS_CONTENT',
  scan_status: 'CLEAN',
  storage_delete_reserved_at: null,
  storage_delete_started_at: null,
  storage_deleted_at: null,
};
const variants: SafeImageVariant[] = [
  {
    profile: 'PUBLIC_THUMBNAIL',
    storageKey: 'private/derived/asset-1/thumb',
    objectVersion: 'thumb-v1',
    mimeType: 'image/png',
    sizeBytes: 12000,
    checksumSha256: 'b'.repeat(64),
    width: 480,
    height: 320,
  },
  {
    profile: 'PUBLIC_DISPLAY',
    storageKey: 'private/derived/asset-1/display',
    objectVersion: 'display-v1',
    mimeType: 'image/png',
    sizeBytes: 90000,
    checksumSha256: 'c'.repeat(64),
    width: 1600,
    height: 1067,
  },
];

function setup(payload: unknown = message.payload) {
  const query = vi.fn(async (strings: TemplateStringsArray) => {
    const sql = strings.join(' ');
    if (sql.includes('WITH candidates')) return [{ ...message, payload }];
    if (sql.includes('FROM media_assets')) return [source];
    if (sql.includes('FROM outbox_messages')) return [{ id: message.id }];
    if (sql.includes('FROM media_asset_variants')) return [];
    return [];
  });
  const execute = vi.fn(async () => 1);
  const tx = { $queryRaw: query, $executeRaw: execute };
  const client = {
    $queryRaw: query,
    $executeRaw: execute,
    $transaction: vi.fn(async (fn: (transaction: typeof tx) => unknown) => fn(tx)),
  };
  const database = {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    get client() {
      return client;
    },
  } as unknown as MediaVariantDatabase;
  const processor = {
    inspectAndCreateSafeVariants: vi.fn(async () => ({
      sourceObjectVersion: source.storage_object_version,
      sourceChecksumSha256: source.checksum,
      detectedMimeType: source.mime_type,
      width: 2400,
      height: 1600,
      totalPixels: 3_840_000,
      exifStripped: true,
      orientationNormalized: true,
      variants,
    })),
  } as unknown as MediaImageProcessingGateway;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  return {
    worker: new MediaVariantWorker(database, processor, audit),
    database,
    processor,
    audit,
    query,
    execute,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe('MediaVariantWorker', () => {
  it('starts in local filesystem mode without image gateway credentials and commits both variants', async () => {
    vi.stubEnv(
      'MEDIA_VARIANT_DATABASE_URL',
      'postgresql://media_variant_worker:ci@localhost:5432/zirocraft_travel',
    );
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const { worker, database, processor, audit, execute } = setup();

    await worker.onModuleInit();

    expect(database.connect).toHaveBeenCalledOnce();
    expect(processor.inspectAndCreateSafeVariants).toHaveBeenCalledWith({
      storageKey: source.storage_key,
      objectVersion: source.storage_object_version,
      expectedMimeType: source.mime_type,
      expectedSizeBytes: 2048,
      expectedChecksumSha256: source.checksum,
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_SAFE_VARIANTS_READY',
        entityId: assetId,
        outcome: 'SUCCESS',
      }),
    );
    await worker.onModuleDestroy();
    expect(database.disconnect).toHaveBeenCalledOnce();
  });

  it('dead-letters malformed or non-CLEAN transition events without processing bytes', async () => {
    vi.stubEnv(
      'MEDIA_VARIANT_DATABASE_URL',
      'postgresql://media_variant_worker:ci@localhost:5432/zirocraft_travel',
    );
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const { worker, processor, execute, audit } = setup({
      ...message.payload,
      toStatus: 'REJECTED',
    });

    await worker.onModuleInit();

    expect(processor.inspectAndCreateSafeVariants).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_VARIANT_DEAD_LETTERED',
        outcome: 'FAILED',
      }),
    );
    await worker.onModuleDestroy();
  });

  it('does not connect when the dedicated database and processor are not configured', async () => {
    const { worker, database, processor } = setup();

    await worker.onModuleInit();

    expect(database.connect).not.toHaveBeenCalled();
    expect(processor.inspectAndCreateSafeVariants).not.toHaveBeenCalled();
    await worker.onModuleDestroy();
  });
});
