import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

const enabled = Boolean(process.env.DATABASE_URL);
const userId = randomUUID();
const email = 'travel-product-revision-' + userId + '@example.test';
const productIds = [randomUUID(), randomUUID()].sort();
const productA = productIds[0]!;
const productB = productIds[1]!;
const revisionIds = new Map<string, string>(productIds.map(id => [id, randomUUID()]));
const context = () => ({
  requestId: randomUUID(),
  sourceIp: '127.0.0.1',
  userAgent: 'travel-product-revision-postgres-integration',
});
const editorial = (title: string) => ({
  schemaVersion: 1,
  templateVersion: 1,
  content: { title, description: 'Deskripsi perjalanan untuk pengujian integrasi.' },
});

describe.skipIf(!enabled)('TravelProductRevisionCoordinator PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  let buildCalls = 0;
  let failOnBuildCall: number | null = null;
  const builder = {
    build: vi.fn(async (
      _tx: unknown,
      _productId: string,
      _revisionId: string,
      source: Record<string, unknown>,
    ) => {
      buildCalls += 1;
      if (failOnBuildCall === buildCalls) throw new Error('integration builder failure');
      return {
        ...source,
        destinations: [],
        experienceCategories: [],
        packages: [],
      };
    }),
  };
  const coordinator = new TravelProductRevisionCoordinator(
    builder as never,
    new TravelProductSnapshotRegistry(),
    new AuditService(),
  );

  beforeAll(async () => {
    await db.$connect();
    await db.$executeRaw`
      INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
      VALUES (${userId}::uuid,${email},${email},'Travel Product Revision Integration','not-a-login-hash','ACTIVE')
    `;
    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      for (const productId of productIds) {
        const revisionId = revisionIds.get(productId)!;
        await tx.$executeRaw`
          INSERT INTO travel_products (id,slug,participation_type,status)
          VALUES (
            ${productId}::uuid,
            ${'revision-integration-' + productId},
            'OPEN_TRIP',
            'DRAFT'
          )
        `;
        await tx.$executeRaw`
          INSERT INTO travel_product_revisions (
            id,travel_product_id,revision_number,content_snapshot,publication_state,edited_by_user_id
          ) VALUES (
            ${revisionId}::uuid,${productId}::uuid,1,${JSON.stringify(editorial('Trip ' + productId))}::jsonb,
            'DRAFT',${userId}::uuid
          )
        `;
        await tx.$executeRaw`
          UPDATE travel_products SET current_draft_revision_id=${revisionId}::uuid
          WHERE id=${productId}::uuid
        `;
      }
    });
  });

  afterAll(async () => {
    try {
      await db.$transaction(async tx => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        await tx.$executeRaw`
          DELETE FROM audit_events
          WHERE entity_type='TRAVEL_PRODUCT_REVISION'
            AND entity_id IN (
              SELECT id FROM travel_product_revisions
              WHERE travel_product_id = ANY(${productIds}::uuid[])
            )
        `;
        await tx.$executeRaw`
          UPDATE travel_products
          SET current_draft_revision_id=NULL,published_revision_id=NULL
          WHERE id = ANY(${productIds}::uuid[])
        `;
        await tx.$executeRaw`
          DELETE FROM travel_product_revisions
          WHERE travel_product_id = ANY(${productIds}::uuid[])
        `;
        await tx.$executeRaw`DELETE FROM travel_products WHERE id = ANY(${productIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM users WHERE id=${userId}::uuid`;
      });
    } finally {
      await db.$disconnect();
    }
  });

  it('rolls back all product revisions and audit rows when one product snapshot build fails', async () => {
    buildCalls = 0;
    failOnBuildCall = 2;
    const before = await db.$queryRaw<Array<{ id: string; current_draft_revision_id: string }>>`
      SELECT id,current_draft_revision_id FROM travel_products
      WHERE id = ANY(${productIds}::uuid[]) ORDER BY id
    `;

    await expect(db.$transaction(tx =>
      coordinator.refreshDrafts(tx as never, [productB, productA], userId, context()),
    )).rejects.toThrow('integration builder failure');

    const after = await db.$queryRaw<Array<{
      id: string; current_draft_revision_id: string; revision_count: number; draft_count: number;
    }>>`
      SELECT p.id,p.current_draft_revision_id,
             count(r.id)::int AS revision_count,
             count(r.id) FILTER (WHERE r.publication_state='DRAFT')::int AS draft_count
      FROM travel_products p
      LEFT JOIN travel_product_revisions r ON r.travel_product_id=p.id
      WHERE p.id = ANY(${productIds}::uuid[])
      GROUP BY p.id,p.current_draft_revision_id
      ORDER BY p.id
    `;
    expect(after.map(row => row.current_draft_revision_id))
      .toEqual(before.map(row => row.current_draft_revision_id));
    expect(after.every(row => row.revision_count === 1 && row.draft_count === 1)).toBe(true);
    const audit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE entity_type='TRAVEL_PRODUCT_REVISION'
        AND entity_id IN (SELECT id FROM travel_product_revisions WHERE travel_product_id=ANY(${productIds}::uuid[]))
    `;
    expect(audit[0]?.count).toBe(0);
  });

  it('serializes concurrent reverse-order refreshes and returns revision metadata for every product', async () => {
    buildCalls = 0;
    failOnBuildCall = null;
    const results = await Promise.all([
      db.$transaction(tx => coordinator.refreshDrafts(tx as never, [productB, productA], userId, context())),
      db.$transaction(tx => coordinator.refreshDrafts(tx as never, [productA, productB], userId, context())),
    ]);

    for (const result of results) {
      expect(result.map(item => item.productId)).toEqual(productIds);
      expect(result.every(item => item.revisionId && item.revisionNumber >= 2)).toBe(true);
    }

    const current = await db.$queryRaw<Array<{
      id: string; revision_number: number; revision_count: number; draft_count: number;
    }>>`
      SELECT p.id,r.revision_number,
             (SELECT count(*)::int FROM travel_product_revisions all_revisions
              WHERE all_revisions.travel_product_id=p.id) AS revision_count,
             (SELECT count(*)::int FROM travel_product_revisions drafts
              WHERE drafts.travel_product_id=p.id AND drafts.publication_state='DRAFT') AS draft_count
      FROM travel_products p
      JOIN travel_product_revisions r
        ON r.id=p.current_draft_revision_id AND r.travel_product_id=p.id
      WHERE p.id = ANY(${productIds}::uuid[])
      ORDER BY p.id
    `;
    expect(current).toHaveLength(2);
    expect(current.every(row => row.revision_number === 3 && row.revision_count === 3 && row.draft_count === 1)).toBe(true);

    const audit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE entity_type='TRAVEL_PRODUCT_REVISION'
        AND entity_id IN (SELECT id FROM travel_product_revisions WHERE travel_product_id=ANY(${productIds}::uuid[]))
    `;
    expect(audit[0]?.count).toBe(4);
  });
});
