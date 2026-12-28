import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { MediaCleanupDatabase } from '../../../../src/modules/media/media-cleanup.database.js';
import { MediaCleanupWorker } from '../../../../src/modules/media/media-cleanup.worker.js';
import { MediaPublicDeliveryGateway } from '../../../../src/modules/media/media-public-delivery.gateway.js';
import { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';

const assetId = 'a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3';
const intentId = 'b4b4b4b4-b4b4-44b4-84b4-b4b4b4b4b4b4';
const messageId = 'c5c5c5c5-c5c5-45c5-85c5-c5c5c5c5c5c5';
const oldDate = new Date(Date.now() - 60_000);

afterEach(() => {
  delete process.env.MEDIA_CLEANUP_DATABASE_URL;
  delete process.env.MEDIA_STORAGE_ADAPTER;
  delete process.env.MEDIA_STORAGE_GATEWAY_URL;
  delete process.env.MEDIA_STORAGE_GATEWAY_API_KEY;
  delete process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_URL;
  delete process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY;
});

function configure() {
  process.env.MEDIA_CLEANUP_DATABASE_URL = 'postgresql://cleanup:test@127.0.0.1:5432/test';
  process.env.MEDIA_STORAGE_ADAPTER = 'local';
  process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_URL = 'https://delivery.example.invalid';
  process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY = 'delivery-test-key';
}

describe('MediaCleanupWorker', () => {
  it('remains paused when no dedicated runtime configuration is present', async () => {
    const queryRaw = vi.fn();
    const database = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      client: { $queryRaw: queryRaw },
    } as unknown as MediaCleanupDatabase;
    const worker = new MediaCleanupWorker(
      database,
      {} as MediaStorageGateway,
      {} as MediaPublicDeliveryGateway,
      {} as AuditService,
    );

    await worker.onModuleInit();
    await worker.processPendingBatch();

    expect(database.connect).not.toHaveBeenCalled();
    expect(queryRaw).not.toHaveBeenCalled();
    await worker.onModuleDestroy();
  });

  it('runs local cleanup without external public-delivery credentials', async () => {
    process.env.MEDIA_CLEANUP_DATABASE_URL = 'postgresql://cleanup:test@127.0.0.1:5432/test';
    process.env.MEDIA_STORAGE_ADAPTER = 'local';
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      $executeRaw: vi.fn().mockResolvedValue(0),
    };
    const client = {
      $transaction: vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx)),
      $queryRaw: vi.fn().mockResolvedValue([]),
    };
    const database = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      client,
    } as unknown as MediaCleanupDatabase;
    const worker = new MediaCleanupWorker(
      database,
      {} as MediaStorageGateway,
      {} as MediaPublicDeliveryGateway,
      {} as AuditService,
    );
    await expect(worker.onModuleInit()).resolves.toBeUndefined();
    expect(database.connect).toHaveBeenCalledOnce();
    await worker.onModuleDestroy();
  });

  it('fails startup when only part of the dedicated runtime configuration is supplied', async () => {
    process.env.MEDIA_CLEANUP_DATABASE_URL = 'postgresql://cleanup:test@127.0.0.1:5432/test';
    const database = { connect: vi.fn(), disconnect: vi.fn() } as unknown as MediaCleanupDatabase;
    const worker = new MediaCleanupWorker(
      database,
      {} as MediaStorageGateway,
      {} as MediaPublicDeliveryGateway,
      {} as AuditService,
    );

    await expect(worker.onModuleInit()).rejects.toThrow('dedicated database identity');
    expect(database.connect).not.toHaveBeenCalled();
  });

  it('requires storage gateway credentials when the provider storage adapter is selected', async () => {
    process.env.MEDIA_CLEANUP_DATABASE_URL = 'postgresql://cleanup:test@127.0.0.1:5432/test';
    process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_URL = 'https://delivery.example.invalid';
    process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY = 'delivery-test-key';
    process.env.MEDIA_STORAGE_ADAPTER = 'provider';
    const database = { connect: vi.fn(), disconnect: vi.fn() } as unknown as MediaCleanupDatabase;
    const worker = new MediaCleanupWorker(
      database,
      {} as MediaStorageGateway,
      {} as MediaPublicDeliveryGateway,
      {} as AuditService,
    );

    await expect(worker.onModuleInit()).rejects.toThrow('storage credentials');
    expect(database.connect).not.toHaveBeenCalled();
  });

  it('invalidates cache and deletes only the pinned source version after all safety checks pass', async () => {
    configure();
    const message = {
      id: messageId,
      aggregate_id: assetId,
      payload: { mediaAssetId: assetId, uploadIntentId: intentId },
      attempt_count: 1,
    };
    const asset = {
      id: assetId,
      storage_key: 'private/quarantine/orphan',
      storage_object_version: 'source-version-17',
      storage_delete_reserved_at: null,
      storage_delete_started_at: null,
      storage_deleted_at: null,
    };
    const intent = {
      id: intentId,
      status: 'REVOKED',
      uploaded_at: oldDate,
      claimed_at: null,
      delete_reserved_at: null,
      deleted_at: null,
    };
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'retention-subject' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ eligible: true }])
        .mockResolvedValueOnce([intent])
        .mockResolvedValueOnce([asset])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ referenced: false }])
        .mockResolvedValueOnce([{ id: 'retention-subject' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ eligible: true }])
        .mockResolvedValueOnce([{ ...intent, status: 'DELETING', delete_reserved_at: oldDate }])
        .mockResolvedValueOnce([{ ...asset, storage_delete_reserved_at: oldDate }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ referenced: false }])
        .mockResolvedValueOnce([{ id: 'retention-subject' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ eligible: true }])
        .mockResolvedValueOnce([{ ...intent, status: 'DELETING', delete_reserved_at: oldDate }])
        .mockResolvedValueOnce([
          { ...asset, storage_delete_reserved_at: oldDate, storage_delete_started_at: oldDate },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ referenced: false }]),
      $executeRaw: vi.fn().mockResolvedValue(1),
    };
    const client = {
      $queryRaw: vi.fn().mockResolvedValueOnce([message]).mockResolvedValueOnce([]),
      $transaction: vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx)),
    };
    const database = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      client,
    } as unknown as MediaCleanupDatabase;
    const storage = {
      deleteObjectVersion: vi.fn().mockResolvedValue(undefined),
    } as unknown as MediaStorageGateway;
    const delivery = {
      invalidateMediaAsset: vi.fn().mockResolvedValue(undefined),
    } as unknown as MediaPublicDeliveryGateway;
    const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const worker = new MediaCleanupWorker(database, storage, delivery, audit);

    await worker.onModuleInit();

    expect(delivery.invalidateMediaAsset).toHaveBeenCalledWith({
      mediaAssetId: assetId,
      objectVersions: ['source-version-17'],
      idempotencyKey: expect.stringContaining('media-cleanup-cache:'),
    });
    expect(
      tx.$queryRaw.mock.calls.some((call) => String(call[0]).includes('destination_media')),
    ).toBe(true);
    expect(storage.deleteObjectVersion).toHaveBeenCalledOnce();
    expect(storage.deleteObjectVersion).toHaveBeenCalledWith({
      storageKey: 'private/quarantine/orphan',
      objectVersion: 'source-version-17',
    });
    expect(audit.record).toHaveBeenCalledTimes(3);
    await worker.onModuleDestroy();
  });
});
