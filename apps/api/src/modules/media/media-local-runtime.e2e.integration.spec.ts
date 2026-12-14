import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PNG } from 'pngjs';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { MediaDeliveryDatabase } from './media-delivery.database.js';
import { MediaDeliveryService } from './media-delivery.service.js';
import { MediaPublicDeliveryGateway } from './media-public-delivery.gateway.js';
import { MediaPublicReadDatabase } from './media-public-read.database.js';
import { MediaRuntimeService } from './media-runtime.service.js';
import { MediaStorageGateway } from './media-storage.gateway.js';
import { LocalFilesystemStorageAdapter } from './local-filesystem-storage.adapter.js';
import { LocalFilesystemStorageController } from './local-filesystem-storage.controller.js';
import { MediaPublicDeliveryController } from './media-public-delivery.controller.js';
import { MediaScannerGateway } from './media-scanner.gateway.js';
import { MediaImageProcessingGateway } from './media-image-processing.gateway.js';
import { MediaVisibilityService } from './media-visibility.service.js';
import { CmsPageService } from '../cms/cms-page.service.js';
import { CmsTemplateRegistry } from '../cms/cms-template.registry.js';

const enabled = Boolean(process.env.DATABASE_URL);
const integrationDescribe = enabled ? describe : describe.skip;
const userId = randomUUID();
const email = `media-local-e2e-${userId}@example.test`;
const slug = `media-local-e2e-${userId}`;
const context = () => ({
  requestId: randomUUID(), sourceIp: '127.0.0.1', userAgent: 'media-local-runtime-e2e',
});
const pageSnapshot = () => ({
  schemaVersion: 1,
  templateVersion: 1,
  content: {
    hero: { title: 'NUN ADVENTURE', subtitle: 'Jelajahi alam Indonesia' },
    story: { heading: 'Cerita Kami', body: 'Petualangan bersama tim NUN ADVENTURE.' },
  },
  mediaSlots: { heroImage: 'HERO' },
});

integrationDescribe('Media Runtime local filesystem HTTP + PostgreSQL integration', () => {
  let db!: PrismaService;
  let audit!: AuditService;
  let root = '';
  let app: INestApplication | undefined;
  let baseUrl = '';
  let pageId: string | undefined;
  let mediaAssetId: string | undefined;
  let uploadIntentId: string | undefined;
  let publicReadDatabase: MediaPublicReadDatabase | undefined;
  let deliveryDatabase: MediaDeliveryDatabase | undefined;
  const originalFetch = globalThis.fetch;
  let adapter!: LocalFilesystemStorageAdapter;
  let storage!: MediaStorageGateway;
  let delivery!: MediaDeliveryService;
  let runtime!: MediaRuntimeService;
  let visibility!: MediaVisibilityService;
  let pages!: CmsPageService;

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'zirocraft-media-local-e2e-'));
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    vi.stubEnv('MEDIA_STORAGE_ROOT', root);
    vi.stubEnv('MEDIA_STORAGE_SIGNING_KEY', 'media-local-e2e-signing-key-32-bytes-minimum');
    vi.stubEnv('MEDIA_SCANNER_DATABASE_URL', process.env.DATABASE_URL!);
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.media-e2e.invalid/');
    vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'media-e2e-scanner-key');
    vi.stubEnv('MEDIA_VARIANT_DATABASE_URL', process.env.DATABASE_URL!);
    vi.stubEnv('MEDIA_DELIVERY_DATABASE_URL', process.env.DATABASE_URL!);
    vi.stubEnv('MEDIA_PUBLIC_READ_DATABASE_URL', process.env.DATABASE_URL!);

    db = new PrismaService();
    await db.$connect();
    audit = new AuditService();
    await db.$executeRaw`
      INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
      VALUES (${userId}::uuid,${email},${email},'Media Local E2E Owner','not-a-login-hash','ACTIVE')
    `;

    adapter = new LocalFilesystemStorageAdapter();
    storage = new MediaStorageGateway(adapter);
    publicReadDatabase = new MediaPublicReadDatabase();
    deliveryDatabase = new MediaDeliveryDatabase();
    delivery = new MediaDeliveryService(publicReadDatabase, new MediaPublicDeliveryGateway(adapter));
    runtime = new MediaRuntimeService(db, audit, storage);
    visibility = new MediaVisibilityService(deliveryDatabase, audit);
    pages = new CmsPageService(db, new CmsTemplateRegistry(), audit, delivery);

    const moduleRef = await Test.createTestingModule({
      controllers: [LocalFilesystemStorageController, MediaPublicDeliveryController],
      providers: [
        { provide: LocalFilesystemStorageAdapter, useValue: adapter },
        { provide: MediaStorageGateway, useValue: storage },
        { provide: MediaDeliveryService, useValue: delivery },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
    vi.stubEnv('MEDIA_STORAGE_PUBLIC_BASE_URL', baseUrl);
  }, 30_000);

  afterAll(async () => {
    try {
      await app?.close();
      await publicReadDatabase?.disconnect();
      await deliveryDatabase?.disconnect();
      if (db) {
        await db.$transaction(async tx => {
          await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
          if (pageId) {
            await tx.$executeRaw`DELETE FROM page_revision_media WHERE page_revision_id IN (SELECT id FROM page_revisions WHERE page_id=${pageId}::uuid)`;
            await tx.$executeRaw`DELETE FROM page_revisions WHERE page_id=${pageId}::uuid`;
            await tx.$executeRaw`DELETE FROM pages WHERE id=${pageId}::uuid`;
            await tx.$executeRaw`DELETE FROM outbox_messages WHERE aggregate_type='PAGE' AND aggregate_id=${pageId}::uuid`;
            await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='PAGE' AND entity_id=${pageId}::uuid`;
            await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope=${'cms.page.create:' + userId}`;
          }
          if (mediaAssetId) {
            await tx.$executeRaw`DELETE FROM legal_hold_subjects WHERE subject_id IN (${mediaAssetId}::uuid,${uploadIntentId}::uuid)`;
            await tx.$executeRaw`DELETE FROM retention_assignments WHERE retention_subject_id IN
              (SELECT id FROM retention_subjects WHERE subject_type='MEDIA_ASSET' AND subject_id=${mediaAssetId}::uuid)`;
            await tx.$executeRaw`DELETE FROM retention_subjects WHERE subject_type='MEDIA_ASSET' AND subject_id=${mediaAssetId}::uuid`;
            await tx.$executeRaw`DELETE FROM outbox_messages WHERE aggregate_type='MEDIA_ASSET' AND aggregate_id=${mediaAssetId}::uuid`;
            await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='MEDIA_ASSET' AND entity_id=${mediaAssetId}::uuid`;
            await tx.$executeRaw`DELETE FROM media_asset_variants WHERE media_asset_id=${mediaAssetId}::uuid`;
            await tx.$executeRaw`DELETE FROM media_asset_upload_intents WHERE media_asset_id=${mediaAssetId}::uuid`;
            await tx.$executeRaw`DELETE FROM media_assets WHERE id=${mediaAssetId}::uuid`;
            await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope=${'media.upload-intent:CMS_CONTENT:' + userId}`;
          }
          await tx.$executeRaw`DELETE FROM users WHERE id=${userId}::uuid`;
        });
        await db.$disconnect();
      }
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      globalThis.fetch = originalFetch;
      if (root) await rm(root, { recursive: true, force: true });
    }
  }, 30_000);

  it('uploads, verifies, scans, writes real variants, publishes, streams HTTP, and denies the old URL after unpublish', async () => {
    const image = PNG.sync.write({
      width: 4, height: 3,
      data: Buffer.from([
        220, 40, 30, 255, 30, 180, 80, 255, 30, 80, 210, 255, 240, 220, 40, 255,
        40, 160, 190, 255, 200, 60, 170, 255, 90, 190, 50, 255, 180, 120, 30, 255,
        20, 30, 40, 255, 80, 90, 100, 255, 140, 150, 160, 255, 210, 220, 230, 255,
      ]),
    });
    const checksum = createHash('sha256').update(image).digest('hex');
    const upload = await runtime.createCmsUploadIntent({
      originalFilename: 'nun-adventure-hero.png',
      mimeType: 'image/png',
      sizeBytes: image.length,
      checksumSha256: checksum,
    }, userId, `media-local-e2e-upload-${userId}`, context());
    const assetId = upload.mediaAssetId;
    mediaAssetId = assetId;
    uploadIntentId = upload.uploadIntentId;

    const uploaded = await originalFetch(upload.uploadTarget.url, {
      method: 'PUT',
      headers: upload.uploadTarget.headers,
      body: Uint8Array.from(image),
    });
    expect(uploaded.status).toBe(204);

    const completed = await runtime.completeCmsUpload(assetId, userId, context());
    expect(completed).toMatchObject({ uploadStatus: 'UPLOADED', scanStatus: 'PENDING_SCAN' });

    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('https://scanner.media-e2e.invalid/')) {
        const request = JSON.parse(String(init?.body)) as { objectVersion: string };
        return new Response(JSON.stringify({
          objectVersion: request.objectVersion,
          status: 'CLEAN',
          engine: 'media-local-e2e-scanner-boundary',
          engineVersion: '1.0.0',
          resultCode: 'NO_THREATS',
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return originalFetch(input, init);
    }));

    const sourceRows = await db.$queryRaw<Array<{
      storage_key: string; storage_object_version: string; mime_type: string; size_bytes: bigint; checksum: string;
    }>>`
      SELECT storage_key,storage_object_version,mime_type,size_bytes,checksum
      FROM media_assets WHERE id=${assetId}::uuid
    `;
    const source = sourceRows[0]!;
    const scanResult = await new MediaScannerGateway().scanObject({
      storageKey: source.storage_key,
      objectVersion: source.storage_object_version,
      mimeType: source.mime_type,
      sizeBytes: Number(source.size_bytes),
      checksumSha256: source.checksum,
    });
    await db.$transaction(async tx => {
      const updated = await tx.$executeRaw`
        UPDATE media_assets SET scan_status=${scanResult.status},scanned_at=clock_timestamp(),
          scan_engine=${scanResult.engine},scan_engine_version=${scanResult.engineVersion},
          scan_result_code=${scanResult.resultCode}
        WHERE id=${assetId}::uuid AND scan_status='PENDING_SCAN'
          AND storage_object_version=${source.storage_object_version}
      `;
      if (updated !== 1) throw new Error('MEDIA_LOCAL_E2E_SCAN_STATE_TRANSITION_FAILED');
      await tx.$executeRaw`
        INSERT INTO outbox_messages(deduplication_key,event_type,event_version,aggregate_type,aggregate_id,payload,status)
        VALUES(${'media-local-e2e-scan-state:' + mediaAssetId},'media.asset.scan_state_changed.v1',1,'MEDIA_ASSET',
          ${assetId}::uuid,${JSON.stringify({mediaAssetId,fromStatus:'PENDING_SCAN',toStatus:scanResult.status})}::jsonb,'PENDING')
        ON CONFLICT(deduplication_key) DO NOTHING
      `;
      await audit.record(tx,{
        actorType:'SYSTEM_WORKER',actorReference:'media-local-e2e-scanner',
        action:'MEDIA_ASSET_SCAN_COMPLETED',entityType:'MEDIA_ASSET',entityId:assetId,outcome:'SUCCESS',
        requestId:'media-local-e2e-scan:'+mediaAssetId,
        reason:'Deterministic scanner boundary accepted the exact uploaded object version.',
        metadata:{engine:scanResult.engine,engineVersion:scanResult.engineVersion,resultCode:scanResult.resultCode},
      });
    });

    const processor = new MediaImageProcessingGateway(storage);
    const inspected = await processor.inspectAndCreateSafeVariants({
      storageKey: source.storage_key,
      objectVersion: source.storage_object_version,
      expectedMimeType: source.mime_type,
      expectedSizeBytes: Number(source.size_bytes),
      expectedChecksumSha256: source.checksum,
    });
    await db.$transaction(async tx => {
      for (const variant of inspected.variants) {
        await tx.$executeRaw`
          INSERT INTO media_asset_variants(
            media_asset_id,profile,source_object_version,source_checksum,storage_key,
            storage_object_version,mime_type,size_bytes,checksum,width,height
          ) VALUES(
            ${assetId}::uuid,${variant.profile},${inspected.sourceObjectVersion},
            ${inspected.sourceChecksumSha256},${variant.storageKey},${variant.objectVersion},
            ${variant.mimeType},${variant.sizeBytes},${variant.checksumSha256},${variant.width},${variant.height}
          )
        `;
      }
      await audit.record(tx,{
        actorType:'SYSTEM_WORKER',actorReference:'media-local-e2e-image-processor',
        action:'MEDIA_ASSET_SAFE_VARIANTS_READY',entityType:'MEDIA_ASSET',entityId:assetId,outcome:'SUCCESS',
        requestId:'media-local-e2e-variants:'+mediaAssetId,
        reason:'Real local image processor wrote immutable PNG variants to the test filesystem.',
        metadata:{profiles:inspected.variants.map(variant=>variant.profile),exifStripped:inspected.exifStripped,
          orientationNormalized:inspected.orientationNormalized},
      });
    });

    const variants = await db.$queryRaw<Array<{ profile: string; storage_key: string; storage_object_version: string; width: number; height: number }>>`
      SELECT profile,storage_key,storage_object_version,width,height FROM media_asset_variants
      WHERE media_asset_id=${assetId}::uuid ORDER BY profile
    `;
    expect(variants.map(row => row.profile)).toEqual(['PUBLIC_DISPLAY', 'PUBLIC_THUMBNAIL']);
    expect(variants.every(row => /^[a-f0-9]{64}$/.test(row.storage_object_version))).toBe(true);
    for (const variant of variants) await stat(resolve(root, variant.storage_key));

    const created = await pages.create({ slug, templateKey: 'ABOUT', contentSnapshot: pageSnapshot() },
      userId, `media-local-e2e-page-${userId}`, context());
    const createdPageId = created.pageId;
    pageId = createdPageId;
    const draft = await pages.updateDraft(createdPageId, created.revisionId!, pageSnapshot(), [{
      mediaAssetId: assetId, usageRole: 'HERO', sortOrder: 0,
      altText: 'Pemandangan petualangan NUN ADVENTURE',
      caption: 'Perjalanan bersama NUN ADVENTURE',
    }], userId, context());

    const assetRows = await db.$queryRaw<Array<{ updated_at: Date }>>`
      SELECT updated_at FROM media_assets WHERE id=${assetId}::uuid
    `;
    const owner: AuthenticatedUser = {
      sessionId: randomUUID(), userId, email, displayName: 'Media Local E2E Owner',
      permissions: ['cms.media.manage'], mfaEnabled: true, mfaMethod: 'TOTP',
      mfaVerifiedAt: new Date().toISOString(),
    };
    await visibility.makeCmsMediaPublic(assetId, owner, {
      reason: 'Menyetujui media CMS setelah scan dan varian aman selesai.',
      expectedUpdatedAt: assetRows[0]!.updated_at.toISOString(),
      idempotencyKey: `media-local-e2e-public-${assetId}`,
    }, context());

    const published = await pages.publish(createdPageId, draft.revisionId, userId, context());
    const publicPage = await pages.getPublicPage(slug);
    expect(publicPage).toMatchObject({ revisionId: published.revisionId, media: [{ usageRole: 'HERO' }] });
    if (!('media' in publicPage) || publicPage.media.length === 0) throw new Error('CMS_PAGE_PUBLIC_MEDIA_MISSING');
    const publicUrl = publicPage.media[0]!.url;
    expect(publicUrl).toContain('/public/media/');

    const publicResponse = await originalFetch(publicUrl);
    expect(publicResponse.status).toBe(200);
    expect(publicResponse.headers.get('content-type')).toContain('image/png');
    expect(publicResponse.headers.get('cache-control')).toContain('no-store');
    const delivered = Buffer.from(await publicResponse.arrayBuffer());
    expect(delivered.length).toBeGreaterThan(20);

    await pages.unpublish(createdPageId, published.revisionId, userId, context());
    const denied = await originalFetch(publicUrl);
    expect(denied.status).toBe(404);

    // Unpublish blocks delivery immediately; immutable historical revision associations
    // remain, so cleanup must not delete these objects as if they were unreferenced orphans.
    for (const variant of variants) await stat(resolve(root, variant.storage_key));
    const persistedSourceRows = await db.$queryRaw<Array<{ storage_key: string }>>`SELECT storage_key FROM media_assets WHERE id=${assetId}::uuid`;
    await stat(resolve(root, persistedSourceRows[0]!.storage_key));
  }, 60_000);
});
