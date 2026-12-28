import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { MediaDeliveryService } from '../../../../src/modules/media/media-delivery.service.js';
import { MediaPublicDeliveryGateway } from '../../../../src/modules/media/media-public-delivery.gateway.js';
import { MediaPublicReadDatabase } from '../../../../src/modules/media/media-public-read.database.js';
import { CmsPageService } from '../../../../src/modules/cms/cms-page.service.js';
import { CmsTemplateRegistry } from '../../../../src/modules/cms/cms-template.registry.js';

const enabled = Boolean(process.env.DATABASE_URL);
const userId = randomUUID();
const email = `cms-page-media-${userId}@example.test`;
const mediaAssetId = randomUUID();
const storageVersion = `cms-page-media-source-${mediaAssetId}`;
const displayVersion = `cms-page-media-display-${mediaAssetId}`;
const thumbnailVersion = `cms-page-media-thumbnail-${mediaAssetId}`;
const slug = `cms-page-media-${userId}`;
const idempotencyKey = `cms-page-media-create-${userId}`;
const checksum = 'a'.repeat(64);
const context = () => ({
  requestId: randomUUID(),
  sourceIp: '127.0.0.1',
  userAgent: 'cms-page-media-postgres-integration',
});
const snapshot = (withHero: boolean) => ({
  schemaVersion: 1,
  templateVersion: 1,
  content: {
    hero: { title: 'NUN ADVENTURE', subtitle: 'Jelajahi alam Indonesia' },
    story: { heading: 'Cerita Kami', body: 'Petualangan bersama tim NUN ADVENTURE.' },
  },
  mediaSlots: withHero ? { heroImage: 'HERO' } : {},
});

describe.skipIf(!enabled)('CMS Page revision media PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const publicReadDatabase = new MediaPublicReadDatabase();
  const delivery = new MediaDeliveryService(publicReadDatabase, new MediaPublicDeliveryGateway());
  const pages = new CmsPageService(db, new CmsTemplateRegistry(), new AuditService(), delivery);
  const originalFetch = globalThis.fetch;
  let pageId: string | undefined;
  let publishedRevisionId: string | undefined;

  beforeAll(async () => {
    await db.$connect();
    await db.$executeRaw`
      INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
      VALUES (${userId}::uuid,${email},${email},'CMS Page Media Integration','not-a-login-hash','ACTIVE')
    `;
    await db.$executeRaw`
      INSERT INTO media_assets (
        id, storage_key, original_filename, mime_type, size_bytes, checksum,
        purpose, visibility, scan_status, scan_engine, scan_engine_version,
        scan_result_code, scanned_at, storage_object_version, uploaded_by_user_id
      ) VALUES (
        ${mediaAssetId}::uuid, ${'private/quarantine/cms_content/' + mediaAssetId},
        'nun-hero.png', 'image/png', 2048, ${checksum},
        'CMS_CONTENT', 'PRIVATE', 'CLEAN', 'integration-scanner', '1.0.0',
        'NO_THREATS', clock_timestamp(), ${storageVersion}, ${userId}::uuid
      )
    `;
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MEDIA_PUBLIC_READ_DATABASE_URL', process.env.DATABASE_URL!);
    vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_URL', 'https://delivery.example.test/');
    vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY', 'integration-only-key');
  });

  afterAll(async () => {
    try {
      await publicReadDatabase.disconnect();
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        if (pageId) {
          await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='PAGE' AND entity_id=${pageId}::uuid`;
          await tx.$executeRaw`DELETE FROM outbox_messages WHERE aggregate_type='PAGE' AND aggregate_id=${pageId}::uuid`;
          await tx.$executeRaw`UPDATE pages SET status='DRAFT',current_draft_revision_id=NULL,published_revision_id=NULL WHERE id=${pageId}::uuid`;
          await tx.$executeRaw`DELETE FROM page_revision_media WHERE page_revision_id IN
            (SELECT id FROM page_revisions WHERE page_id=${pageId}::uuid)`;
          await tx.$executeRaw`DELETE FROM page_revisions WHERE page_id=${pageId}::uuid`;
          await tx.$executeRaw`DELETE FROM pages WHERE id=${pageId}::uuid`;
          await tx.$executeRaw`DELETE FROM slug_redirects WHERE entity_type='PAGE' AND old_slug=${slug}`;
          await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope=${'cms.page.create:' + userId} AND idempotency_key=${idempotencyKey}`;
        }
        await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='MEDIA_ASSET' AND entity_id=${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM media_asset_variants WHERE media_asset_id=${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM media_assets WHERE id=${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM users WHERE id=${userId}::uuid`;
      });
    } finally {
      await db.$disconnect();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      globalThis.fetch = originalFetch;
    }
  });

  it('pins associations to each immutable revision and gates publish and public delivery', async () => {
    const initial = await pages.create(
      {
        slug,
        templateKey: 'ABOUT',
        contentSnapshot: snapshot(true),
      },
      userId,
      idempotencyKey,
      context(),
    );
    pageId = initial.pageId;

    const attached = await pages.updateDraft(
      pageId,
      initial.revisionId!,
      snapshot(true),
      [
        {
          mediaAssetId,
          usageRole: 'HERO',
          sortOrder: 0,
          altText: 'Pemandangan petualangan NUN',
          caption: 'Perjalanan bersama NUN ADVENTURE',
        },
      ],
      userId,
      context(),
    );

    const adminAfterAttach = await pages.getAdmin(pageId);
    expect(adminAfterAttach.draft).toMatchObject({
      mediaAssociations: [
        {
          mediaAssetId,
          usageRole: 'HERO',
          sortOrder: 0,
          altText: 'Pemandangan petualangan NUN',
          caption: 'Perjalanan bersama NUN ADVENTURE',
        },
      ],
    });

    await expect(
      pages.publish(pageId, attached.revisionId, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'CMS_PAGE_PUBLISH_MEDIA_NOT_READY' } });

    await db.$executeRaw`
      UPDATE media_assets SET visibility='PUBLIC', updated_at=clock_timestamp()
      WHERE id=${mediaAssetId}::uuid
    `;
    await expect(
      pages.publish(pageId, attached.revisionId, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'CMS_PAGE_PUBLISH_MEDIA_NOT_READY' } });

    await db.$executeRaw`
      INSERT INTO media_asset_variants (
        media_asset_id, profile, source_object_version, source_checksum,
        storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
      ) VALUES
        (${mediaAssetId}::uuid, 'PUBLIC_THUMBNAIL', ${storageVersion}, ${checksum},
         ${'private/derived/' + mediaAssetId + '/thumbnail'}, ${thumbnailVersion},
         'image/png', 12000, ${'b'.repeat(64)}, 480, 320),
        (${mediaAssetId}::uuid, 'PUBLIC_DISPLAY', ${storageVersion}, ${checksum},
         ${'private/derived/' + mediaAssetId + '/display'}, ${displayVersion},
         'image/png', 48000, ${'c'.repeat(64)}, 1200, 800)
    `;

    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { objectVersion: string };
      return new Response(
        JSON.stringify({
          url: 'https://cdn.example.test/media/' + encodeURIComponent(body.objectVersion),
          objectVersion: body.objectVersion,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const published = await pages.publish(pageId, attached.revisionId, userId, context());
    publishedRevisionId = published.revisionId;
    expect(published.status).toBe('PUBLISHED');

    const publicPage = await pages.getPublicPage(slug);
    expect(publicPage).toMatchObject({
      revisionId: publishedRevisionId,
      media: [
        {
          url: 'https://cdn.example.test/media/' + encodeURIComponent(displayVersion),
          usageRole: 'HERO',
          altText: 'Pemandangan petualangan NUN',
          caption: 'Perjalanan bersama NUN ADVENTURE',
          sortOrder: 0,
        },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      mediaAssetId,
      profile: 'PUBLIC_DISPLAY',
      storageKey: 'private/derived/' + mediaAssetId + '/display',
      objectVersion: displayVersion,
    });

    const detached = await pages.updateDraft(
      pageId,
      publishedRevisionId,
      snapshot(false),
      [],
      userId,
      context(),
    );
    const adminAfterDetach = await pages.getAdmin(pageId);
    expect(adminAfterDetach.draft).toMatchObject({ mediaAssociations: [] });
    expect(adminAfterDetach.published).toMatchObject({
      mediaAssociations: [{ mediaAssetId, usageRole: 'HERO' }],
    });

    const republished = await pages.publish(pageId, detached.revisionId, userId, context());
    expect(republished.status).toBe('PUBLISHED');
    await expect(pages.getPublicPage(slug)).resolves.toMatchObject({
      revisionId: detached.revisionId,
      media: [],
    });

    const historical = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM page_revision_media
      WHERE page_revision_id=${publishedRevisionId}::uuid AND media_asset_id=${mediaAssetId}::uuid
    `;
    expect(historical[0]?.count).toBe(1);
  });
});
