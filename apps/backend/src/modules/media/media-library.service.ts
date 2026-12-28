import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';

type MediaPurpose = 'CMS_CONTENT' | 'CATALOG_CONTENT';
interface MediaLibraryRow {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: bigint;
  purpose: string;
  visibility: string;
  scan_status: string;
  public_delivery_blocked_at: Date | null;
  storage_deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface MediaLibraryQuery {
  page?: string | undefined;
  pageSize?: string | undefined;
  scanStatus?: string | undefined;
  visibility?: string | undefined;
}

@Injectable()
export class MediaLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listCmsMedia(query: MediaLibraryQuery) {
    return this.list('CMS_CONTENT', query);
  }

  listCatalogMedia(query: MediaLibraryQuery) {
    return this.list('CATALOG_CONTENT', query);
  }

  getCmsMedia(mediaAssetId: string) {
    return this.get('CMS_CONTENT', mediaAssetId);
  }

  getCatalogMedia(mediaAssetId: string) {
    return this.get('CATALOG_CONTENT', mediaAssetId);
  }

  requestCmsRescan(
    mediaAssetId: string,
    actor: string,
    reason: string,
    idempotencyKey: string,
    ctx: AuditRequestContext,
  ) {
    return this.requestRescan('CMS_CONTENT', mediaAssetId, actor, reason, idempotencyKey, ctx);
  }

  requestCatalogRescan(
    mediaAssetId: string,
    actor: string,
    reason: string,
    idempotencyKey: string,
    ctx: AuditRequestContext,
  ) {
    return this.requestRescan('CATALOG_CONTENT', mediaAssetId, actor, reason, idempotencyKey, ctx);
  }

  private async requestRescan(
    purpose: MediaPurpose,
    mediaAssetId: string,
    actor: string,
    rawReason: string,
    rawIdempotencyKey: string,
    ctx: AuditRequestContext,
  ) {
    const reason = rawReason?.trim() ?? '';
    const idempotencyKey = rawIdempotencyKey?.trim() ?? '';
    if (
      reason.length < 10 ||
      reason.length > 500 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(reason)
    ) {
      throw new BadRequestException({ code: 'MEDIA_RESCAN_REASON_INVALID' });
    }
    if (
      !idempotencyKey ||
      idempotencyKey.length > 200 ||
      /[\u0000-\u001f\u007f]/.test(idempotencyKey)
    ) {
      throw new BadRequestException({ code: 'INVALID_IDEMPOTENCY_KEY' });
    }

    const scope = 'media.rescan:' + purpose + ':' + actor;
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          actor,
          purpose,
          mediaAssetId,
          reason,
        }),
      )
      .digest('hex');

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<
        Array<{ locked: number }>
      >`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + idempotencyKey}, 0))) AS lock_acquired`;
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, expires_at)
        VALUES (${scope}, ${idempotencyKey}, ${requestHash}, ${mediaAssetId}::uuid, clock_timestamp() + INTERVAL '24 hours')
        ON CONFLICT (scope, idempotency_key) DO NOTHING
        RETURNING id
      `;
      if (!inserted[0]) {
        const existingRows = await tx.$queryRaw<
          Array<{ request_hash: string; response_reference: string; is_expired: boolean }>
        >`
          SELECT request_hash, response_reference, expires_at <= clock_timestamp() AS is_expired
          FROM idempotency_records
          WHERE scope = ${scope} AND idempotency_key = ${idempotencyKey}
        `;
        const existing = existingRows[0];
        if (!existing || existing.is_expired)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (existing.request_hash !== requestHash || existing.response_reference !== mediaAssetId) {
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        }
        return {
          mediaAssetId,
          scanStatus: 'PENDING_SCAN' as const,
          replayed: true,
          alreadyQueued: true,
        };
      }

      const assets = await tx.$queryRaw<
        Array<{
          id: string;
          purpose: string;
          scan_status: string;
          storage_object_version: string | null;
          storage_delete_reserved_at: Date | null;
          storage_delete_started_at: Date | null;
          storage_deleted_at: Date | null;
        }>
      >`
        SELECT id, purpose, scan_status, storage_object_version,
               storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at
        FROM media_assets WHERE id = ${mediaAssetId}::uuid FOR UPDATE
      `;
      const asset = assets[0];
      if (!asset || asset.purpose !== purpose)
        throw new NotFoundException({ code: 'MEDIA_ASSET_NOT_FOUND' });
      if (asset.scan_status !== 'PENDING_SCAN') {
        throw new ConflictException({ code: 'MEDIA_RESCAN_REQUIRES_PENDING_SCAN' });
      }
      if (!asset.storage_object_version)
        throw new ConflictException({ code: 'MEDIA_ASSET_PINNED_VERSION_MISSING' });
      if (
        asset.storage_delete_reserved_at ||
        asset.storage_delete_started_at ||
        asset.storage_deleted_at
      ) {
        throw new ConflictException({ code: 'MEDIA_ASSET_DELETION_RESERVED' });
      }

      const activeJobs = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM outbox_messages
        WHERE aggregate_id = ${mediaAssetId}::uuid
          AND event_type = 'media.asset.scan_requested.v1'
          AND status IN ('PENDING', 'RETRY_WAIT', 'PROCESSING')
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
      `;
      const alreadyQueued = activeJobs.length > 0;
      if (!alreadyQueued) {
        const deduplicationKey =
          'media.asset.scan_requested.manual:' +
          mediaAssetId +
          ':' +
          createHash('sha256').update(idempotencyKey).digest('hex');
        await tx.$executeRaw`
          INSERT INTO outbox_messages (
            deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
          ) VALUES (
            ${deduplicationKey}, 'media.asset.scan_requested.v1', 1, 'MEDIA_ASSET', ${mediaAssetId}::uuid,
            jsonb_build_object('mediaAssetId', ${mediaAssetId}::text), 'PENDING'
          )
          ON CONFLICT (deduplication_key) DO NOTHING
        `;
      }

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'MEDIA_ASSET_RESCAN_REQUESTED',
        entityType: 'MEDIA_ASSET',
        entityId: mediaAssetId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: { purpose, alreadyQueued },
      });
      return { mediaAssetId, scanStatus: 'PENDING_SCAN' as const, replayed: false, alreadyQueued };
    });
  }

  private async list(purpose: MediaPurpose, query: MediaLibraryQuery) {
    const page = this.parseInteger(query.page, 1, 1, 100_000, 'MEDIA_PAGE_INVALID');
    const pageSize = this.parseInteger(query.pageSize, 50, 1, 100, 'MEDIA_PAGE_SIZE_INVALID');
    const filters = ['purpose = $1'];
    const values: unknown[] = [purpose];

    if (query.scanStatus !== undefined && query.scanStatus !== '') {
      const scanStatus = query.scanStatus.trim().toUpperCase();
      if (!['PENDING_SCAN', 'CLEAN', 'REJECTED', 'QUARANTINED'].includes(scanStatus)) {
        throw new BadRequestException({ code: 'MEDIA_SCAN_STATUS_FILTER_INVALID' });
      }
      values.push(scanStatus);
      filters.push(`scan_status = $${values.length}`);
    }
    if (query.visibility !== undefined && query.visibility !== '') {
      const visibility = query.visibility.trim().toUpperCase();
      if (!['PRIVATE', 'PUBLIC'].includes(visibility)) {
        throw new BadRequestException({ code: 'MEDIA_VISIBILITY_FILTER_INVALID' });
      }
      values.push(visibility);
      filters.push(`visibility = $${values.length}`);
    }

    const where = filters.join(' AND ');
    const totals = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `SELECT COUNT(*)::bigint AS total FROM media_assets WHERE ${where}`,
      ...values,
    );
    const total = Number(totals[0]?.total ?? 0n);
    const offset = (page - 1) * pageSize;
    const rows = await this.prisma.$queryRawUnsafe<MediaLibraryRow[]>(
      `SELECT id, original_filename, mime_type, size_bytes, purpose, visibility, scan_status,
              public_delivery_blocked_at, storage_deleted_at, created_at, updated_at
       FROM media_assets
       WHERE ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      ...values,
      pageSize,
      offset,
    );

    return {
      page,
      pageSize,
      total,
      items: rows.map((row) => this.toSafeMetadata(row)),
    };
  }

  private async get(purpose: MediaPurpose, mediaAssetId: string) {
    const rows = await this.prisma.$queryRawUnsafe<MediaLibraryRow[]>(
      `SELECT id, original_filename, mime_type, size_bytes, purpose, visibility, scan_status,
              public_delivery_blocked_at, storage_deleted_at, created_at, updated_at
       FROM media_assets
       WHERE id = $1::uuid AND purpose = $2`,
      mediaAssetId,
      purpose,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'MEDIA_ASSET_NOT_FOUND' });
    return this.toSafeMetadata(rows[0]);
  }

  private toSafeMetadata(row: MediaLibraryRow) {
    return {
      mediaAssetId: row.id,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      sizeBytes: Number(row.size_bytes),
      purpose: row.purpose,
      visibility: row.visibility,
      scanStatus: row.scan_status,
      publicDeliveryBlocked: row.public_delivery_blocked_at !== null,
      deleted: row.storage_deleted_at !== null,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }

  private parseInteger(
    value: string | undefined,
    fallback: number,
    minimum: number,
    maximum: number,
    code: string,
  ): number {
    if (value === undefined || value === '') return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
      throw new BadRequestException({ code });
    }
    return parsed;
  }
}
