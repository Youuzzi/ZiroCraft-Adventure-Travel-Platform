import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { MediaScanWorker } from '../../../../src/modules/media/media-scan.worker.js';
import type { MediaScannerDatabase } from '../../../../src/modules/media/media-scanner.database.js';
import type { MediaScannerGateway } from '../../../../src/modules/media/media-scanner.gateway.js';

const mediaAssetId = '11111111-1111-4111-8111-111111111111';
const message = {
  id: '22222222-2222-4222-8222-222222222222',
  aggregate_id: mediaAssetId,
  payload: { mediaAssetId },
  attempt_count: 1,
};
const asset = {
  id: mediaAssetId,
  storage_key: 'private/quarantine/cms_content/asset-1',
  storage_object_version: 'provider-version-0009',
  mime_type: 'image/png',
  size_bytes: 128n,
  checksum: 'a'.repeat(64),
  purpose: 'CMS_CONTENT',
  visibility: 'PRIVATE',
  scan_status: 'PENDING_SCAN',
  storage_delete_reserved_at: null,
  storage_delete_started_at: null,
  storage_deleted_at: null,
};

function setup(
  scannerResult = {
    status: 'CLEAN' as const,
    engine: 'scanner-adapter',
    engineVersion: '1.2.3',
    resultCode: 'NO_THREATS',
  },
  eventPayload: unknown = message.payload,
  attemptCount = 1,
) {
  const query = vi.fn(async (strings: TemplateStringsArray) => {
    const sql = strings.join(' ');
    if (sql.includes('WITH candidates'))
      return [{ ...message, payload: eventPayload, attempt_count: attemptCount }];
    if (sql.includes('FROM media_assets')) return [asset];
    if (sql.includes('FROM outbox_messages')) return [{ id: message.id }];
    return [];
  });
  const execute = vi.fn(async (...args: unknown[]) => {
    void args;
    return 1;
  });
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
  } as unknown as MediaScannerDatabase;
  const scanner = {
    scanObject: vi.fn(async () => scannerResult),
  } as unknown as MediaScannerGateway;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  return {
    worker: new MediaScanWorker(database, scanner, audit),
    database,
    scanner,
    audit,
    query,
    execute,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('MediaScanWorker', () => {
  it('scans the exact pinned version and commits state, audit, and Outbox atomically', async () => {
    vi.stubEnv(
      'MEDIA_SCANNER_DATABASE_URL',
      'postgresql://media_scanner:ci@localhost:5432/zirocraft_travel',
    );
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.example.invalid/');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'ci-scanner-key');
    const { worker, scanner, audit, execute, database } = setup();

    await worker.onModuleInit();

    expect(database.connect).toHaveBeenCalledOnce();
    expect(scanner.scanObject).toHaveBeenCalledWith({
      storageKey: asset.storage_key,
      objectVersion: asset.storage_object_version,
      mimeType: asset.mime_type,
      sizeBytes: 128,
      checksumSha256: asset.checksum,
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[0]?.[0]).toBeDefined();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_SCAN_COMPLETED',
        entityId: mediaAssetId,
        outcome: 'SUCCESS',
      }),
    );
    await worker.onModuleDestroy();
    expect(database.disconnect).toHaveBeenCalledOnce();
  });

  it('retries a transient scanner failure without changing the asset scan state', async () => {
    vi.stubEnv(
      'MEDIA_SCANNER_DATABASE_URL',
      'postgresql://media_scanner:ci@localhost:5432/zirocraft_travel',
    );
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.example.invalid/');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'ci-scanner-key');
    const { worker, scanner, execute } = setup();
    vi.mocked(scanner.scanObject).mockRejectedValueOnce(new Error('MEDIA_SCANNER_UNAVAILABLE'));

    await worker.onModuleInit();

    expect(execute).toHaveBeenCalledOnce();
    expect(execute.mock.calls[0]?.[0]).toBeDefined();
    await worker.onModuleDestroy();
  });

  it('retries scanner throttling instead of dead-lettering the request', async () => {
    vi.stubEnv(
      'MEDIA_SCANNER_DATABASE_URL',
      'postgresql://media_scanner:ci@localhost:5432/zirocraft_travel',
    );
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.example.invalid/');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'ci-scanner-key');
    const { worker, scanner, execute } = setup();
    vi.mocked(scanner.scanObject).mockRejectedValueOnce(new Error('MEDIA_SCANNER_HTTP_429'));

    await worker.onModuleInit();

    expect(execute).toHaveBeenCalledOnce();
    expect(execute.mock.calls[0]).toContain('RETRY_WAIT');
    await worker.onModuleDestroy();
  });

  it('dead-letters permanent scanner authorization failures', async () => {
    vi.stubEnv(
      'MEDIA_SCANNER_DATABASE_URL',
      'postgresql://media_scanner:ci@localhost:5432/zirocraft_travel',
    );
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.example.invalid/');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'ci-scanner-key');
    const { worker, scanner, execute } = setup();
    vi.mocked(scanner.scanObject).mockRejectedValueOnce(new Error('MEDIA_SCANNER_HTTP_401'));

    await worker.onModuleInit();

    expect(execute).toHaveBeenCalledOnce();
    expect(execute.mock.calls[0]).toContain('DEAD_LETTER');
    await worker.onModuleDestroy();
  });

  it('dead-letters malformed scan events without calling the scanner', async () => {
    vi.stubEnv(
      'MEDIA_SCANNER_DATABASE_URL',
      'postgresql://media_scanner:ci@localhost:5432/zirocraft_travel',
    );
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.example.invalid/');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'ci-scanner-key');
    const { worker, scanner, audit, execute } = setup(undefined, {
      mediaAssetId,
      unexpected: true,
    });

    await worker.onModuleInit();

    expect(scanner.scanObject).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledOnce();
    expect(execute.mock.calls[0]).toContain('DEAD_LETTER');
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_SCAN_DEAD_LETTERED',
        outcome: 'FAILED',
      }),
    );
    await worker.onModuleDestroy();
  });

  it('does not start without either scanner endpoint or dedicated database identity', async () => {
    const { worker, database, scanner } = setup();

    await worker.onModuleInit();

    expect(database.connect).not.toHaveBeenCalled();
    expect(scanner.scanObject).not.toHaveBeenCalled();
    await worker.onModuleDestroy();
  });
});
