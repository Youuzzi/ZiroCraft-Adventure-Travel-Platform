import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { CmsPageService } from '../../../../src/modules/cms/cms-page.service.js';
import { CmsTemplateRegistry } from '../../../../src/modules/cms/cms-template.registry.js';

const enabled = Boolean(process.env.DATABASE_URL);
const userId = randomUUID();
const email = `cms-page-${userId}@example.test`;
const key = `cms-page-create-${userId}`;
const originalSlug = `cms-page-${userId}`;
const renamedSlug = `cms-renamed-${userId}`;
const finalSlug = `cms-final-${userId}`;
const context = () => ({
  requestId: randomUUID(),
  sourceIp: '127.0.0.1',
  userAgent: 'cms-page-postgres-integration',
});
const snapshot = (title: string) => ({
  schemaVersion: 1,
  templateVersion: 1,
  content: { title, intro: 'Konten direktori tim.' },
  mediaSlots: {},
});

describe.skipIf(!enabled)('CMS Page PostgreSQL lifecycle integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const pages = new CmsPageService(db, new CmsTemplateRegistry(), new AuditService());
  let pageId: string | undefined;
  const createdPages: Array<{ id: string; slug: string; idempotencyKey: string }> = [];
  let firstRevisionId: string | undefined;
  let publishedRevisionId: string | undefined;

  beforeAll(async () => {
    await db.$connect();
    await db.$executeRaw`
      INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
      VALUES (${userId}::uuid,${email},${email},'CMS Page Integration','not-a-login-hash','ACTIVE')
    `;
  });

  afterAll(async () => {
    try {
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        for (const created of createdPages) {
          await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='PAGE' AND entity_id=${created.id}::uuid`;
          await tx.$executeRaw`DELETE FROM outbox_messages WHERE aggregate_type='PAGE' AND aggregate_id=${created.id}::uuid`;
          await tx.$executeRaw`UPDATE pages SET status='DRAFT',current_draft_revision_id=NULL,published_revision_id=NULL WHERE id=${created.id}::uuid`;
          await tx.$executeRaw`DELETE FROM page_revisions WHERE page_id=${created.id}::uuid`;
          await tx.$executeRaw`DELETE FROM pages WHERE id=${created.id}::uuid`;
          await tx.$executeRaw`DELETE FROM slug_redirects WHERE entity_type='PAGE' AND old_slug IN (${created.slug},${renamedSlug})`;
          await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope=${'cms.page.create:' + userId} AND idempotency_key=${created.idempotencyKey}`;
        }
        await tx.$executeRaw`DELETE FROM users WHERE id=${userId}::uuid`;
      });
    } finally {
      await db.$disconnect();
    }
  });

  it('creates, revises, previews, publishes, renames, redirects and unpublishes atomically', async () => {
    const createInput = {
      slug: originalSlug,
      templateKey: 'TEAM_DIRECTORY',
      contentSnapshot: snapshot('Tim NUN ADVENTURE'),
    };
    const concurrentResults = await Promise.all([
      pages.create(createInput, userId, key, context()),
      pages.create(createInput, userId, key, context()),
    ]);
    const initial = concurrentResults.find((result) => !result.replayed)!;
    const concurrentReplay = concurrentResults.find((result) => result.replayed)!;
    expect(concurrentReplay).toEqual({ ...initial, replayed: true });
    pageId = initial.pageId;
    createdPages.push({ id: initial.pageId, slug: originalSlug, idempotencyKey: key });
    if (!('revisionId' in initial))
      throw new Error('Initial Page creation did not return its first revision');
    firstRevisionId = initial.revisionId;

    const replay = await pages.create(createInput, userId, key, context());
    expect(replay).toEqual({ ...initial, replayed: true });

    const draft = await pages.updateDraft(
      pageId,
      firstRevisionId!,
      snapshot('Kenali Tim NUN'),
      undefined,
      userId,
      context(),
    );
    await expect(pages.preview(pageId, draft.revisionId, userId, context())).resolves.toMatchObject(
      {
        slug: originalSlug,
        content: { title: 'Kenali Tim NUN', intro: 'Konten direktori tim.' },
      },
    );

    const published = await pages.publish(pageId, draft.revisionId, userId, context());
    publishedRevisionId = published.revisionId;
    await expect(pages.getPublicPage(originalSlug)).resolves.toMatchObject({
      slug: originalSlug,
      templateKey: 'TEAM_DIRECTORY',
      revisionId: publishedRevisionId,
    });

    await pages.renameSlug(pageId, renamedSlug, publishedRevisionId!, userId, context());
    await pages.renameSlug(pageId, finalSlug, publishedRevisionId!, userId, context());
    await expect(pages.getPublicPage(originalSlug)).resolves.toEqual({
      redirectTo: `/public/pages/${finalSlug}`,
    });
    await expect(pages.getPublicPage(renamedSlug)).resolves.toEqual({
      redirectTo: `/public/pages/${finalSlug}`,
    });
    await expect(pages.getPublicPage(finalSlug)).resolves.toMatchObject({
      slug: finalSlug,
      revisionId: publishedRevisionId,
    });

    await pages.unpublish(pageId, publishedRevisionId!, userId, context());
    await expect(pages.getPublicPage(finalSlug)).rejects.toBeInstanceOf(NotFoundException);
    await expect(pages.create(createInput, userId, key, context())).resolves.toEqual({
      ...initial,
      replayed: true,
    });

    const auditRows = await db.$queryRaw<Array<{ action: string; count: number }>>`
      SELECT action,count(*)::int AS count FROM audit_events
      WHERE entity_type='PAGE' AND entity_id=${pageId}::uuid
      GROUP BY action
    `;
    const actions = new Map(auditRows.map((row) => [row.action, row.count]));
    expect(actions.get('CMS_PAGE_CREATED')).toBe(1);
    expect(actions.get('CMS_PAGE_DRAFT_SAVED')).toBe(1);
    expect(actions.get('CMS_PAGE_PREVIEWED')).toBe(1);
    expect(actions.get('CMS_PAGE_PUBLISHED')).toBe(1);
    expect(actions.get('CMS_PAGE_SLUG_RENAMED')).toBe(2);
    expect(actions.get('CMS_PAGE_UNPUBLISHED')).toBe(1);

    const outboxRows = await db.$queryRaw<Array<{ event_type: string; count: number }>>`
      SELECT event_type,count(*)::int AS count FROM outbox_messages
      WHERE aggregate_type='PAGE' AND aggregate_id=${pageId}::uuid
      GROUP BY event_type
    `;
    const events = new Map(outboxRows.map((row) => [row.event_type, row.count]));
    expect(events.get('cms.content.published.v1')).toBe(1);
    expect(events.get('cms.content.slug_renamed.v1')).toBe(2);
    expect(events.get('cms.content.unpublished.v1')).toBe(1);
  });

  it.each([
    {
      templateKey: 'HOME' as const,
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: { hero: { title: 'Beranda NUN' } },
        mediaSlots: {},
      },
    },
    {
      templateKey: 'ABOUT' as const,
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: {
          hero: { title: 'Tentang NUN' },
          story: { heading: 'Cerita Kami', body: 'Petualangan bersama.' },
        },
        mediaSlots: {},
      },
    },
    {
      templateKey: 'CONTACT' as const,
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: 'Hubungi Kami', intro: 'Tim siap membantu.' },
        mediaSlots: {},
      },
    },
    {
      templateKey: 'POLICY' as const,
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: {
          title: 'Kebijakan Privasi',
          sections: [{ heading: 'Data', body: 'Data digunakan untuk operasional.' }],
        },
        mediaSlots: {},
      },
    },
    {
      templateKey: 'TEAM_DIRECTORY' as const,
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: 'Tim NUN ADVENTURE' },
        mediaSlots: {},
      },
    },
  ])(
    'creates, publishes, reads publicly, and unpublishes the $templateKey template',
    async ({ templateKey, contentSnapshot }) => {
      const templateSlug = `cms-${templateKey.toLowerCase().replaceAll('_', '-')}-${userId}`;
      const templateKeyIdempotency = `cms-page-${templateKey.toLowerCase().replaceAll('_', '-')}-${userId}`;
      const created = await pages.create(
        {
          slug: templateSlug,
          templateKey,
          contentSnapshot,
        },
        userId,
        templateKeyIdempotency,
        context(),
      );
      if (!('revisionId' in created))
        throw new Error(`Initial ${templateKey} page did not return its first revision`);
      createdPages.push({
        id: created.pageId,
        slug: templateSlug,
        idempotencyKey: templateKeyIdempotency,
      });

      const published = await pages.publish(created.pageId, created.revisionId, userId, context());
      await expect(pages.getPublicPage(templateSlug)).resolves.toMatchObject({
        slug: templateSlug,
        templateKey,
        revisionId: published.revisionId,
      });
      await pages.unpublish(created.pageId, published.revisionId, userId, context());
      await expect(pages.getPublicPage(templateSlug)).rejects.toBeInstanceOf(NotFoundException);
    },
  );
});
