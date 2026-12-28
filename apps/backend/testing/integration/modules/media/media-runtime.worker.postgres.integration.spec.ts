import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { MediaScannerDatabase } from '../../../../src/modules/media/media-scanner.database.js';
import { MediaScannerGateway } from '../../../../src/modules/media/media-scanner.gateway.js';
import { MediaScanWorker } from '../../../../src/modules/media/media-scan.worker.js';
import { MediaVariantDatabase } from '../../../../src/modules/media/media-variant.database.js';
import { MediaImageProcessingGateway } from '../../../../src/modules/media/media-image-processing.gateway.js';
import { MediaVariantWorker } from '../../../../src/modules/media/media-variant.worker.js';

const enabled = Boolean(process.env.DATABASE_URL);
const mediaAssetId = randomUUID();
const scannerEventId = randomUUID();
const storageKey = 'private/quarantine/cms_content/' + mediaAssetId;
const sourceVersion = 'postgres-worker-source-' + mediaAssetId;
const sourceChecksum = 'a'.repeat(64);
const thumbnailVersion = 'postgres-worker-thumbnail-' + mediaAssetId;
const displayVersion = 'postgres-worker-display-' + mediaAssetId;

describe.skipIf(!enabled)('Media Runtime PostgreSQL worker lifecycle integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const audit = new AuditService();
  const scannerDatabase = new MediaScannerDatabase();
  const variantDatabase = new MediaVariantDatabase();
  const scannerLogin = 'media_scan_it_' + randomUUID().replaceAll('-', '').slice(0, 12);
  const variantLogin = 'media_variant_it_' + randomUUID().replaceAll('-', '').slice(0, 12);
  const scannerPassword = randomUUID().replaceAll('-', '');
  const variantPassword = randomUUID().replaceAll('-', '');
  let scannerUrl = '';
  let variantUrl = '';

  beforeAll(async () => {
    await db.$connect();
    await db.$executeRawUnsafe(`CREATE ROLE ${scannerLogin} LOGIN PASSWORD '${scannerPassword}'`);
    await db.$executeRawUnsafe(`CREATE ROLE ${variantLogin} LOGIN PASSWORD '${variantPassword}'`);
    await db.$executeRawUnsafe('GRANT media_scanner TO ' + scannerLogin);
    await db.$executeRawUnsafe('GRANT media_variant_processor TO ' + variantLogin);
    const scannerConnection = new URL(process.env.DATABASE_URL!);
    scannerConnection.username = scannerLogin;
    scannerConnection.password = scannerPassword;
    scannerUrl = scannerConnection.toString();
    const variantConnection = new URL(process.env.DATABASE_URL!);
    variantConnection.username = variantLogin;
    variantConnection.password = variantPassword;
    variantUrl = variantConnection.toString();
    await db.$executeRaw`
      INSERT INTO media_assets (
        id, storage_key, original_filename, mime_type, size_bytes, checksum,
        purpose, visibility, scan_status, storage_object_version
      ) VALUES (
        ${mediaAssetId}::uuid, ${storageKey}, 'worker-integration.png', 'image/png',
        128, ${sourceChecksum}, 'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN', ${sourceVersion}
      )
    `;
    await db.$executeRaw`
      INSERT INTO outbox_messages (
        id, deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
      ) VALUES (
        ${scannerEventId}::uuid, ${'media-scan-worker-integration:' + mediaAssetId},
        'media.asset.scan_requested.v1', 1, 'MEDIA_ASSET', ${mediaAssetId}::uuid,
        jsonb_build_object('mediaAssetId', ${mediaAssetId}::text), 'PENDING'
      )
    `;
  });

  afterAll(async () => {
    try {
      await scannerDatabase?.disconnect();
      await variantDatabase?.disconnect();
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type = 'MEDIA_ASSET' AND entity_id = ${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM outbox_messages WHERE aggregate_type = 'MEDIA_ASSET' AND aggregate_id = ${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM media_asset_variants WHERE media_asset_id = ${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM media_assets WHERE id = ${mediaAssetId}::uuid`;
      });
    } finally {
      await db.$executeRawUnsafe('REVOKE media_scanner FROM ' + scannerLogin);
      await db.$executeRawUnsafe('REVOKE media_variant_processor FROM ' + variantLogin);
      await db.$executeRawUnsafe('DROP ROLE IF EXISTS ' + scannerLogin);
      await db.$executeRawUnsafe('DROP ROLE IF EXISTS ' + variantLogin);
      await db.$disconnect();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it('runs scanner and variant workers against PostgreSQL and persists the complete pinned-version lifecycle', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const request = JSON.parse(String(init?.body)) as Record<string, unknown>;
      if (url.endsWith('/v1/scans')) {
        return new Response(
          JSON.stringify({
            objectVersion: request.objectVersion,
            status: 'CLEAN',
            engine: 'postgres-integration-scanner',
            engineVersion: '1.0.0',
            resultCode: 'NO_THREATS',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error('Unexpected media provider request: ' + url);
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MEDIA_SCANNER_DATABASE_URL', scannerUrl);
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.example.invalid/');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'postgres-integration-scanner-key');
    vi.stubEnv('MEDIA_VARIANT_DATABASE_URL', variantUrl);
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');

    const scanner = new MediaScanWorker(scannerDatabase, new MediaScannerGateway(), audit);
    await scanner.onModuleInit();
    await scanner.onModuleDestroy();

    const scannerOutbox = await db.$queryRaw<
      Array<{ status: string; last_error: string | null; attempt_count: number }>
    >`
      SELECT status, last_error, attempt_count FROM outbox_messages WHERE id = ${scannerEventId}::uuid
    `;
    expect(scannerOutbox[0]).toMatchObject({
      status: 'PROCESSED',
      last_error: null,
      attempt_count: 1,
    });

    const scanned = await db.$queryRaw<
      Array<{
        scan_status: string;
        scan_engine: string | null;
        scan_result_code: string | null;
      }>
    >`
      SELECT scan_status, scan_engine, scan_result_code
      FROM media_assets WHERE id = ${mediaAssetId}::uuid
    `;
    expect(scanned[0]).toEqual({
      scan_status: 'CLEAN',
      scan_engine: 'postgres-integration-scanner',
      scan_result_code: 'NO_THREATS',
    });

    const imageProcessor = {
      inspectAndCreateSafeVariants: vi.fn(async () => ({
        sourceObjectVersion: sourceVersion,
        sourceChecksumSha256: sourceChecksum,
        detectedMimeType: 'image/png' as const,
        width: 1200,
        height: 800,
        totalPixels: 960_000,
        exifStripped: true as const,
        orientationNormalized: true as const,
        variants: [
          {
            profile: 'PUBLIC_THUMBNAIL' as const,
            storageKey: 'private/derived/' + mediaAssetId + '/thumbnail',
            objectVersion: thumbnailVersion,
            mimeType: 'image/png' as const,
            sizeBytes: 12_000,
            checksumSha256: 'b'.repeat(64),
            width: 480,
            height: 320,
          },
          {
            profile: 'PUBLIC_DISPLAY' as const,
            storageKey: 'private/derived/' + mediaAssetId + '/display',
            objectVersion: displayVersion,
            mimeType: 'image/png' as const,
            sizeBytes: 48_000,
            checksumSha256: 'c'.repeat(64),
            width: 1200,
            height: 800,
          },
        ],
      })),
    } as unknown as MediaImageProcessingGateway;
    const variant = new MediaVariantWorker(variantDatabase, imageProcessor, audit);
    await variant.onModuleInit();
    await variant.onModuleDestroy();

    const storedVariants = await db.$queryRaw<
      Array<{
        profile: string;
        source_object_version: string;
        storage_object_version: string;
        storage_key: string;
      }>
    >`
      SELECT profile, source_object_version, storage_object_version, storage_key
      FROM media_asset_variants
      WHERE media_asset_id = ${mediaAssetId}::uuid
      ORDER BY profile
    `;
    expect(storedVariants).toEqual([
      {
        profile: 'PUBLIC_DISPLAY',
        source_object_version: sourceVersion,
        storage_object_version: displayVersion,
        storage_key: 'private/derived/' + mediaAssetId + '/display',
      },
      {
        profile: 'PUBLIC_THUMBNAIL',
        source_object_version: sourceVersion,
        storage_object_version: thumbnailVersion,
        storage_key: 'private/derived/' + mediaAssetId + '/thumbnail',
      },
    ]);

    const variantAudit = await db.$queryRaw<Array<{ action: string; count: number }>>`
      SELECT action, count(*)::int AS count
      FROM audit_events
      WHERE entity_type = 'MEDIA_ASSET' AND entity_id = ${mediaAssetId}::uuid
      GROUP BY action
    `;
    const actions = new Map(variantAudit.map((row) => [row.action, row.count]));
    expect(actions.get('MEDIA_ASSET_SCAN_COMPLETED')).toBe(1);
    expect(actions.get('MEDIA_ASSET_SAFE_VARIANTS_READY')).toBe(1);

    expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual([
      'https://scanner.example.invalid/v1/scans',
    ]);
  });
});
