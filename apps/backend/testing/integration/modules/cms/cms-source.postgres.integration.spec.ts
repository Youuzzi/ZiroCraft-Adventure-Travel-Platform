import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { CmsSourceService } from '../../../../src/modules/cms/cms-source.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const userId = randomUUID();
const email = `cms-source-${userId}@example.test`;
const menuId = randomUUID();
const menuCode = `cms-source-${userId}`;
const navigationItemId = randomUUID();
const navigationSecondItemId = randomUUID();
const galleryMediaId = randomUUID();
const galleryStorageKey = `private/quarantine/cms_content/${galleryMediaId}`;
const galleryStorageVersion = `cms-source-gallery-version-${galleryMediaId}`;
const faqSortOrder = Number.parseInt(randomUUID().replaceAll('-', '').slice(0, 7), 16);
const faqCreateKey = `faq-create-${userId}`;
const faqUpdateKey = `faq-update-${userId}`;
const navigationKey = `navigation-${userId}`;
const galleryCreateKey = `gallery-create-${userId}`;
const galleryItemsKey = `gallery-items-${userId}`;
const gallerySlug = `cms-source-${userId}`;
const context = () => ({
  requestId: randomUUID(),
  sourceIp: '127.0.0.1',
  userAgent: 'cms-source-postgres-integration',
});

describe.skipIf(!enabled)('CMS Source PostgreSQL idempotency integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const source = new CmsSourceService(db, new AuditService());
  let faqId: string | undefined;
  let galleryId: string | undefined;

  beforeAll(async () => {
    await db.$connect();
    await db.$executeRaw`
      INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
      VALUES (${userId}::uuid,${email},${email},'CMS Source Integration','not-a-login-hash','ACTIVE')
    `;
    await db.$executeRaw`
      INSERT INTO navigation_menus (id,code,name)
      VALUES (${menuId}::uuid,${menuCode},'CMS Source Integration')
    `;
    await db.$executeRaw`
      INSERT INTO media_assets (
        id,storage_key,original_filename,mime_type,size_bytes,checksum,
        purpose,visibility,scan_status,scan_engine,scan_engine_version,
        scan_result_code,scanned_at,storage_object_version
      ) VALUES (
        ${galleryMediaId}::uuid,${galleryStorageKey},'cms-source-gallery.png',
        'image/png',2048,${'a'.repeat(64)},'CMS_CONTENT','PRIVATE','CLEAN',
        'integration-scanner','1.0.0','NO_THREATS',clock_timestamp(),${galleryStorageVersion}
      )
    `;
  });

  afterAll(async () => {
    try {
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        await tx.$executeRaw`
          DELETE FROM audit_events
          WHERE (entity_type='FAQ_ITEM' AND entity_id IN (SELECT id FROM faq_items WHERE question LIKE ${'CMS Source Integration %'}))
             OR (entity_type='NAVIGATION_MENU' AND entity_id=${menuId}::uuid)
             OR (entity_type='GALLERY_ALBUM' AND entity_id IN (SELECT id FROM gallery_albums WHERE slug=${gallerySlug}))
        `;
        await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope IN (
          ${'cms.faq.create:' + userId},
          ${'cms.faq.update:' + userId + ':' + (faqId ?? '')},
          ${'cms.navigation.replace:' + userId + ':' + menuId},
          ${'cms.gallery.create:' + userId},
          ${'cms.gallery.items:' + userId + ':' + (galleryId ?? '')}
        )`;
        await tx.$executeRaw`DELETE FROM faq_items WHERE question LIKE ${'CMS Source Integration %'}`;
        await tx.$executeRaw`DELETE FROM navigation_items WHERE menu_id=${menuId}::uuid`;
        await tx.$executeRaw`DELETE FROM navigation_menus WHERE id=${menuId}::uuid`;
        await tx.$executeRaw`DELETE FROM gallery_items WHERE album_id IN (SELECT id FROM gallery_albums WHERE slug=${gallerySlug})`;
        await tx.$executeRaw`DELETE FROM gallery_albums WHERE slug=${gallerySlug}`;
        await tx.$executeRaw`DELETE FROM media_assets WHERE id=${galleryMediaId}::uuid`;
        await tx.$executeRaw`DELETE FROM users WHERE id=${userId}::uuid`;
      });
    } finally {
      await db.$disconnect();
    }
  });

  it('persists exact FAQ create and update responses for replay after the current row changes', async () => {
    const input = {
      question: 'CMS Source Integration FAQ',
      answer: 'Original FAQ answer.',
      category: 'INTEGRATION',
      sortOrder: faqSortOrder,
      isPublished: false,
    };
    const [first, concurrentReplay] = await Promise.all([
      source.createFaq(input, userId, faqCreateKey, context()),
      source.createFaq(input, userId, faqCreateKey, context()),
    ]);
    expect(concurrentReplay).toEqual(first);
    faqId = String(first.id);

    await db.$executeRaw`UPDATE faq_items SET question='CMS Source Integration changed after create' WHERE id=${faqId}::uuid`;
    await expect(source.createFaq(input, userId, faqCreateKey, context())).resolves.toEqual(first);

    const updateInput = {
      question: 'CMS Source Integration updated FAQ',
      answer: 'Updated answer.',
    };
    const updated = await source.updateFaq(faqId, updateInput, userId, faqUpdateKey, context());
    await db.$executeRaw`UPDATE faq_items SET question='CMS Source Integration changed after update' WHERE id=${faqId}::uuid`;
    await expect(
      source.updateFaq(faqId, updateInput, userId, faqUpdateKey, context()),
    ).resolves.toEqual(updated);

    const snapshot = await db.$queryRaw<
      Array<{ create_snapshot: unknown; update_snapshot: unknown }>
    >`
      SELECT
        (SELECT response_snapshot FROM idempotency_records
         WHERE scope=${'cms.faq.create:' + userId} AND idempotency_key=${faqCreateKey}) AS create_snapshot,
        (SELECT response_snapshot FROM idempotency_records
         WHERE scope=${'cms.faq.update:' + userId + ':' + faqId} AND idempotency_key=${faqUpdateKey}) AS update_snapshot
    `;
    expect(snapshot[0]?.create_snapshot).toMatchObject({
      question: input.question,
      answer: input.answer,
    });
    expect(snapshot[0]?.update_snapshot).toMatchObject({
      question: updateInput.question,
      answer: updateInput.answer,
    });
    const currentFaq = await db.$queryRaw<
      Array<{ question: string }>
    >`SELECT question FROM faq_items WHERE id=${faqId}::uuid`;
    expect(currentFaq[0]?.question).toBe('CMS Source Integration changed after update');

    const audit = await db.$queryRaw<Array<{ action: string; count: number }>>`
      SELECT action,count(*)::int AS count FROM audit_events
      WHERE entity_type='FAQ_ITEM' AND entity_id=${faqId}::uuid
      GROUP BY action
    `;
    expect(new Map(audit.map((row) => [row.action, row.count]))).toEqual(
      new Map([
        ['CMS_FAQ_CREATED', 1],
        ['CMS_FAQ_UPDATED', 1],
      ]),
    );
  });

  it('replays the original Navigation replacement snapshot without another mutation or audit', async () => {
    const input = [
      {
        id: navigationItemId,
        label: 'CMS Source Integration First',
        targetType: 'URL' as const,
        targetValue: 'http://nunadventure.com',
        sortOrder: 0,
        isActive: true,
      },
      {
        id: navigationSecondItemId,
        label: 'CMS Source Integration Second',
        targetType: 'SYSTEM_ROUTE' as const,
        targetValue: 'TRIP_CATALOG',
        sortOrder: 1,
        isActive: true,
      },
    ];
    const first = await source.replaceNavigation(menuId, input, userId, navigationKey, context());
    await db.$executeRaw`UPDATE navigation_items SET label='CMS Source Integration changed' WHERE id=${navigationItemId}::uuid`;
    await expect(
      source.replaceNavigation(menuId, input, userId, navigationKey, context()),
    ).resolves.toEqual(first);

    const snapshot = await db.$queryRaw<Array<{ response_snapshot: unknown }>>`
      SELECT response_snapshot FROM idempotency_records
      WHERE scope=${'cms.navigation.replace:' + userId + ':' + menuId}
        AND idempotency_key=${navigationKey}
    `;
    expect(snapshot[0]?.response_snapshot).toEqual(first);
    const currentNavigation = await db.$queryRaw<
      Array<{ label: string }>
    >`SELECT label FROM navigation_items WHERE id=${navigationItemId}::uuid`;
    expect(currentNavigation[0]?.label).toBe('CMS Source Integration changed');
    const audit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE entity_type='NAVIGATION_MENU' AND entity_id=${menuId}::uuid
        AND action='CMS_NAVIGATION_REPLACED'
    `;
    expect(audit[0]?.count).toBe(1);
  });

  it('replays Gallery creation snapshot and deterministic Gallery item replacement', async () => {
    const createInput = {
      slug: gallerySlug,
      title: 'CMS Source Integration Gallery',
      description: 'Original gallery description.',
    };
    const created = await source.createGallery(createInput, userId, galleryCreateKey, context());
    galleryId = String(created.id);
    await db.$executeRaw`UPDATE gallery_albums SET title='CMS Source Integration changed after create' WHERE id=${galleryId}::uuid`;
    await expect(
      source.createGallery(createInput, userId, galleryCreateKey, context()),
    ).resolves.toEqual(created);
    const currentAlbum = await db.$queryRaw<
      Array<{ title: string }>
    >`SELECT title FROM gallery_albums WHERE id=${galleryId}::uuid`;
    expect(currentAlbum[0]?.title).toBe('CMS Source Integration changed after create');

    const items = [
      { mediaAssetId: galleryMediaId, sortOrder: 0, caption: 'Original gallery caption.' },
    ];
    const firstItems = await source.replaceGalleryItems(
      galleryId,
      items,
      userId,
      galleryItemsKey,
      context(),
    );
    await db.$executeRaw`UPDATE gallery_items SET caption='CMS Source Integration changed caption' WHERE album_id=${galleryId}::uuid`;
    await expect(
      source.replaceGalleryItems(galleryId, items, userId, galleryItemsKey, context()),
    ).resolves.toEqual(firstItems);
    const currentItem = await db.$queryRaw<
      Array<{ caption: string | null }>
    >`SELECT caption FROM gallery_items WHERE album_id=${galleryId}::uuid`;
    expect(currentItem[0]?.caption).toBe('CMS Source Integration changed caption');

    const snapshot = await db.$queryRaw<Array<{ response_snapshot: unknown }>>`
      SELECT response_snapshot FROM idempotency_records
      WHERE scope=${'cms.gallery.create:' + userId} AND idempotency_key=${galleryCreateKey}
    `;
    expect(snapshot[0]?.response_snapshot).toEqual(created);
    const audit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE entity_type='GALLERY_ALBUM' AND entity_id=${galleryId}::uuid
    `;
    expect(audit[0]?.count).toBe(2);
  });
});
