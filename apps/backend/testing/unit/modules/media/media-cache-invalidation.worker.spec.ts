import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { MediaCacheInvalidationDatabase } from '../../../../src/modules/media/media-cache-invalidation.database.js';
import { MediaCacheInvalidationWorker } from '../../../../src/modules/media/media-cache-invalidation.worker.js';
import type { MediaPublicDeliveryGateway } from '../../../../src/modules/media/media-public-delivery.gateway.js';

const assetId = '11111111-1111-4111-8111-111111111111';
const assetId2 = '22222222-2222-4222-8222-222222222222';
interface TestMessage {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  payload: unknown;
  attempt_count: number;
}
const approvedMessage: TestMessage = {
  id: '33333333-3333-4333-8333-333333333333',
  aggregate_type: 'MEDIA_ASSET',
  aggregate_id: assetId,
  event_type: 'media.asset.public_delivery_approved.v1',
  payload: { mediaAssetId: assetId },
  attempt_count: 1,
};
const versions = [
  { storage_object_version: 'thumbnail-version-001' },
  { storage_object_version: 'display-version-001' },
];

function setup(
  options: {
    messages?: TestMessage[];
    pageAssets?: Array<{ media_asset_id: string }>;
    siteAssets?: Array<{ media_asset_id: string }>;
    catalogAssets?: Array<{ media_asset_id: string }>;
    teamAssets?: Array<{ media_asset_id: string }>;
    variantVersions?: typeof versions;
  } = {},
) {
  const messages = options.messages ?? [approvedMessage];
  const query = vi.fn(async (strings: TemplateStringsArray) => {
    const sql = strings.join(' ');
    if (sql.includes('WITH candidates')) return messages;
    if (sql.includes('FROM media_asset_variants')) return options.variantVersions ?? versions;
    if (sql.includes('FROM page_revision_media'))
      return options.pageAssets ?? [{ media_asset_id: assetId }, { media_asset_id: assetId2 }];
    if (sql.includes('FROM site_configuration_revision_media')) return options.siteAssets ?? [];
    if (sql.includes('FROM travel_product_revision_media'))
      return options.catalogAssets ?? [{ media_asset_id: assetId }];
    if (sql.includes('FROM team_member_profile_revision_media'))
      return options.teamAssets ?? [{ media_asset_id: assetId2 }];
    if (sql.includes('FROM outbox_messages')) return [{ id: approvedMessage.id }];
    return [];
  });
  const execute = vi.fn(async () => 1);
  const tx = { $queryRaw: query, $executeRaw: execute };
  const client = {
    $queryRaw: query,
    $executeRaw: execute,
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const database = {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    get client() {
      return client;
    },
  } as unknown as MediaCacheInvalidationDatabase;
  const gateway = {
    invalidateMediaAsset: vi.fn(async () => undefined),
  } as unknown as MediaPublicDeliveryGateway;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  return {
    worker: new MediaCacheInvalidationWorker(database, gateway, audit),
    database,
    gateway,
    audit,
    query,
    execute,
  };
}

function configure() {
  vi.stubEnv(
    'MEDIA_CACHE_INVALIDATION_DATABASE_URL',
    'postgresql://media_cache_invalidation_worker:ci@localhost:5432/zirocraft_travel',
  );
  vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_URL', 'https://delivery.example.invalid/');
  vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY', 'ci-delivery-key');
}

afterEach(() => vi.unstubAllEnvs());

describe('MediaCacheInvalidationWorker', () => {
  it('invalidates exact derivative versions after public approval and commits Outbox/Audit together', async () => {
    configure();
    const { worker, database, gateway, audit, execute } = setup();

    await worker.onModuleInit();

    expect(database.connect).toHaveBeenCalledOnce();
    expect(gateway.invalidateMediaAsset).toHaveBeenCalledWith({
      mediaAssetId: assetId,
      objectVersions: ['thumbnail-version-001', 'display-version-001'],
      idempotencyKey: 'media-cache-invalidation:' + approvedMessage.id + ':' + assetId,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_PUBLIC_CACHE_INVALIDATED',
        entityId: assetId,
        outcome: 'SUCCESS',
      }),
    );
    expect(execute).toHaveBeenCalledOnce();
    await worker.onModuleDestroy();
    expect(database.disconnect).toHaveBeenCalledOnce();
  });

  it('resolves all revision-associated assets for CMS content publication and unpublication', async () => {
    configure();
    const message = {
      ...approvedMessage,
      aggregate_type: 'PAGE',
      aggregate_id: '44444444-4444-4444-8444-444444444444',
      event_type: 'cms.content.unpublished.v1',
      payload: { revisionId: '55555555-5555-4555-8555-555555555555' },
    };
    const { worker, gateway } = setup({ messages: [message] });

    await worker.onModuleInit();

    expect(gateway.invalidateMediaAsset).toHaveBeenCalledTimes(2);
    expect(gateway.invalidateMediaAsset).toHaveBeenCalledWith(
      expect.objectContaining({ mediaAssetId: assetId }),
    );
    expect(gateway.invalidateMediaAsset).toHaveBeenCalledWith(
      expect.objectContaining({ mediaAssetId: assetId2 }),
    );
    await worker.onModuleDestroy();
  });

  it('resolves all revision-associated assets for Catalog TravelProduct publication lifecycle events', async () => {
    configure();
    const message: TestMessage = {
      ...approvedMessage,
      aggregate_type: 'TRAVEL_PRODUCT',
      aggregate_id: '44444444-4444-4444-8444-444444444444',
      event_type: 'catalog.travel_product.unpublished.v1',
      payload: { revisionId: '55555555-5555-4555-8555-555555555555' },
    };
    const { worker, gateway, query } = setup({ messages: [message] });

    await worker.onModuleInit();

    expect(
      query.mock.calls.some((call) => call[0].join(' ').includes('travel_product_revision_media')),
    ).toBe(true);
    expect(gateway.invalidateMediaAsset).toHaveBeenCalledWith(
      expect.objectContaining({ mediaAssetId: assetId }),
    );
    await worker.onModuleDestroy();
  });

  it('resolves Team Directory revision assets for publish lifecycle and reorder events', async () => {
    configure();
    const message: TestMessage = {
      ...approvedMessage,
      aggregate_type: 'TEAM_MEMBER_PROFILE',
      aggregate_id: '77777777-7777-4777-8777-777777777777',
      event_type: 'cms.team_member.reordered.v1',
      payload: { profileId: '77777777-7777-4777-8777-777777777777' },
    };
    const { worker, gateway, query } = setup({
      messages: [message],
      teamAssets: [{ media_asset_id: assetId2 }],
    });

    await worker.onModuleInit();

    expect(
      query.mock.calls.some((call) =>
        call[0].join(' ').includes('team_member_profile_revision_media'),
      ),
    ).toBe(true);
    expect(gateway.invalidateMediaAsset).toHaveBeenCalledWith(
      expect.objectContaining({ mediaAssetId: assetId2 }),
    );
    await worker.onModuleDestroy();
  });

  it('dead-letters unsupported CMS aggregate types instead of silently skipping invalidation', async () => {
    configure();
    const message = {
      ...approvedMessage,
      aggregate_type: 'UNKNOWN',
      event_type: 'cms.content.unpublished.v1',
    };
    const { worker, gateway, audit, execute } = setup({
      messages: [message] as Array<typeof approvedMessage>,
    });

    await worker.onModuleInit();

    expect(gateway.invalidateMediaAsset).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_PUBLIC_CACHE_INVALIDATION_DEAD_LETTERED',
        outcome: 'FAILED',
      }),
    );
    await worker.onModuleDestroy();
  });

  it('does not start for local no-store public delivery because there is no external cache to invalidate', async () => {
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const { worker, database, gateway } = setup();

    await worker.onModuleInit();

    expect(database.connect).not.toHaveBeenCalled();
    expect(gateway.invalidateMediaAsset).not.toHaveBeenCalled();
    await worker.onModuleDestroy();
  });

  it('does not connect when the dedicated worker identity and gateway are not configured', async () => {
    const { worker, database, gateway } = setup();

    await worker.onModuleInit();

    expect(database.connect).not.toHaveBeenCalled();
    expect(gateway.invalidateMediaAsset).not.toHaveBeenCalled();
    await worker.onModuleDestroy();
  });
});
