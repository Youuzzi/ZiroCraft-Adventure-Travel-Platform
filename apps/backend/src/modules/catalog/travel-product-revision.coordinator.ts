import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { TravelProductSnapshotBuilder } from './travel-product-snapshot.builder.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

type RevisionExecutor = Pick<
  PrismaService,
  '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'
>;
type LockedProduct = {
  id: string;
  status: string;
  current_draft_revision_id: string | null;
  published_revision_id: string | null;
};
type SourceRevision = { id: string; content_snapshot: unknown; publication_state: string };
type NewRevision = {
  id: string;
  travel_product_id: string;
  revision_number: number;
  content_snapshot: unknown;
};

@Injectable()
export class TravelProductRevisionCoordinator {
  constructor(
    private readonly builder: TravelProductSnapshotBuilder,
    private readonly registry: TravelProductSnapshotRegistry,
    private readonly audit: AuditService,
  ) {}

  /**
   * Must be called inside the same transaction as the source mutation.
   * Locks products in deterministic UUID order and rolls back the whole batch
   * if any product cannot produce a valid complete snapshot.
   */
  async refreshDrafts(
    tx: RevisionExecutor,
    productIds: string[],
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<Array<{ productId: string; revisionId: string; revisionNumber: number }>> {
    const ids = [...new Set(productIds)].sort();
    if (ids.length === 0) return [];

    const products = await tx.$queryRawUnsafe<LockedProduct[]>(
      `SELECT id, status, current_draft_revision_id, published_revision_id
       FROM travel_products
       WHERE id = ANY($1::uuid[])
       ORDER BY id
       FOR UPDATE`,
      ids,
    );
    if (products.length !== ids.length)
      throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });

    const createdRevisions: Array<{
      productId: string;
      revisionId: string;
      revisionNumber: number;
    }> = [];
    for (const product of products) {
      if (product.status === 'ARCHIVED') {
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_ARCHIVED' });
      }
      const baseRevisionId = product.current_draft_revision_id ?? product.published_revision_id;
      if (!baseRevisionId) {
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_BASE_REQUIRED' });
      }
      const baseRows = await tx.$queryRawUnsafe<SourceRevision[]>(
        `SELECT id, content_snapshot, publication_state
         FROM travel_product_revisions
         WHERE id = $1::uuid AND travel_product_id = $2::uuid
         FOR UPDATE`,
        baseRevisionId,
        product.id,
      );
      const base = baseRows[0];
      if (
        !base ||
        (product.current_draft_revision_id && base.publication_state !== 'DRAFT') ||
        (!product.current_draft_revision_id && base.publication_state !== 'PUBLISHED')
      ) {
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_BASE_INVALID' });
      }

      const rawSnapshot = base.content_snapshot as Record<string, unknown>;
      const editorial = this.registry.validateDraft({
        schemaVersion: rawSnapshot?.schemaVersion,
        templateVersion: rawSnapshot?.templateVersion,
        content: rawSnapshot?.content,
        ...(rawSnapshot?.seo !== undefined ? { seo: rawSnapshot.seo } : {}),
      });
      if (product.current_draft_revision_id) {
        const discarded = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `UPDATE travel_product_revisions
           SET publication_state = 'DISCARDED'
           WHERE id = $1::uuid AND travel_product_id = $2::uuid AND publication_state = 'DRAFT'
           RETURNING id`,
          product.current_draft_revision_id,
          product.id,
        );
        if (!discarded[0])
          throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_CONFLICT' });
      }

      const numberRows = await tx.$queryRawUnsafe<Array<{ revision_number: number }>>(
        'SELECT COALESCE(MAX(revision_number), 0) + 1 AS revision_number FROM travel_product_revisions WHERE travel_product_id = $1::uuid',
        product.id,
      );
      const revisionNumber = numberRows[0]?.revision_number;
      if (!revisionNumber)
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_NUMBER_FAILED' });
      const revisionId = randomUUID();
      const inserted = await tx.$queryRawUnsafe<NewRevision[]>(
        `INSERT INTO travel_product_revisions
           (id, travel_product_id, revision_number, content_snapshot, publication_state, edited_by_user_id)
         VALUES ($1::uuid, $2::uuid, $3, '{}'::jsonb, 'DRAFT', $4::uuid)
         RETURNING id, travel_product_id, revision_number, content_snapshot`,
        revisionId,
        product.id,
        revisionNumber,
        actor,
      );
      if (!inserted[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_CREATE_FAILED' });

      const snapshot = await this.builder.build(tx, product.id, revisionId, editorial);
      const saved = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `UPDATE travel_product_revisions SET content_snapshot = $2::jsonb
         WHERE id = $1::uuid AND travel_product_id = $3::uuid AND publication_state = 'DRAFT'
         RETURNING id`,
        revisionId,
        JSON.stringify(snapshot),
        product.id,
      );
      if (!saved[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_SNAPSHOT_FAILED' });

      const pointer = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `UPDATE travel_products
         SET current_draft_revision_id = $2::uuid, updated_at = clock_timestamp()
         WHERE id = $1::uuid
           AND current_draft_revision_id IS NOT DISTINCT FROM $3::uuid
           AND published_revision_id IS NOT DISTINCT FROM $4::uuid
         RETURNING id`,
        product.id,
        revisionId,
        product.current_draft_revision_id,
        product.published_revision_id,
      );
      if (!pointer[0])
        throw new ConflictException({ code: 'TRAVEL_PRODUCT_REVISION_POINTER_CONFLICT' });

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'TRAVEL_PRODUCT_SOURCE_REVISION_CREATED',
        entityType: 'TRAVEL_PRODUCT_REVISION',
        entityId: revisionId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: { productId: product.id, baseRevisionId, revisionNumber, sourceMutation: true },
      });
      createdRevisions.push({ productId: product.id, revisionId, revisionNumber });
    }
    return createdRevisions;
  }
}
