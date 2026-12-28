import { HttpException, Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaCacheInvalidationDatabase } from './media-cache-invalidation.database.js';
import { MediaPublicDeliveryGateway } from './media-public-delivery.gateway.js';

interface ClaimedInvalidationMessage {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  payload: unknown;
  attempt_count: number;
}
interface VariantVersionRow {
  storage_object_version: string;
}

function errorCode(error: unknown): string {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    if (
      response &&
      typeof response === 'object' &&
      'code' in response &&
      typeof response.code === 'string' &&
      /^[A-Z0-9_]{1,120}$/.test(response.code)
    )
      return response.code;
  }
  return error instanceof Error && /^[A-Z0-9_]{1,120}$/.test(error.message)
    ? error.message
    : 'MEDIA_CACHE_INVALIDATION_FAILED';
}

function directAssetId(message: ClaimedInvalidationMessage): string {
  if (
    message.aggregate_type !== 'MEDIA_ASSET' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      message.aggregate_id,
    )
  ) {
    throw new Error('MEDIA_CACHE_EVENT_INVALID');
  }
  if (message.event_type === 'media.asset.scan_state_changed.v1') {
    if (!message.payload || typeof message.payload !== 'object' || Array.isArray(message.payload)) {
      throw new Error('MEDIA_CACHE_EVENT_INVALID');
    }
    const payload = message.payload as Record<string, unknown>;
    if (
      payload.mediaAssetId !== message.aggregate_id ||
      !['REJECTED', 'QUARANTINED'].includes(String(payload.toStatus))
    ) {
      throw new Error('MEDIA_CACHE_EVENT_INVALID');
    }
  }
  return message.aggregate_id;
}

@Injectable()
export class MediaCacheInvalidationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaCacheInvalidationWorker.name);
  private readonly workerId = 'media-cache-invalidation:' + randomUUID();
  private timer: NodeJS.Timeout | undefined;
  private enabled = false;
  private running = false;

  constructor(
    private readonly database: MediaCacheInvalidationDatabase,
    private readonly gateway: MediaPublicDeliveryGateway,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (await isRuntimeMaintenanceActive()) {
      this.enabled = false;
      return;
    }
    const databaseUrl = process.env.MEDIA_CACHE_INVALIDATION_DATABASE_URL?.trim();
    const gatewayUrl = process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_URL?.trim();
    const gatewayKey = process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY?.trim();
    const localStorage = process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() === 'local';
    if (localStorage) {
      this.logger.log(
        'Media cache invalidation worker is disabled for local no-store public delivery',
      );
      return;
    }
    if (!databaseUrl && !gatewayUrl && !gatewayKey) {
      this.logger.warn(
        'Media cache invalidation worker is paused; dedicated database identity and gateway are not configured',
      );
      return;
    }
    if (!databaseUrl || !gatewayUrl || !gatewayKey) {
      throw new Error(
        'MEDIA_CACHE_INVALIDATION_DATABASE_URL and provider gateway credentials must be configured together',
      );
    }
    await this.database.connect(databaseUrl);
    this.enabled = true;
    this.timer = setInterval(() => {
      void this.processPendingBatch().catch(() =>
        this.logger.error('Media cache invalidation batch failed'),
      );
    }, 5_000);
    this.timer.unref();
    await this.processPendingBatch();
  }

  async pauseForMaintenance(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.enabled = false;
    const deadline = Date.now() + 120_000;
    while (this.running && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 25));
    if (this.running) throw new Error('BACKUP_WORKER_DRAIN_TIMEOUT');
    await this.database.disconnect();
  }

  async resumeAfterMaintenance(): Promise<void> {
    await this.onModuleInit();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pauseForMaintenance();
  }
  async processPendingBatch(): Promise<void> {
    if (!this.enabled || this.running) return;
    this.running = true;
    try {
      const messages = await this.database.client.$queryRaw<ClaimedInvalidationMessage[]>`
        WITH candidates AS (
          SELECT id FROM outbox_messages
          WHERE (
            event_type = 'media.asset.public_delivery_approved.v1'
            OR (event_type = 'media.asset.scan_state_changed.v1'
              AND payload->>'toStatus' IN ('REJECTED', 'QUARANTINED'))
            OR event_type IN ('cms.content.published.v1', 'cms.content.unpublished.v1',
              'catalog.travel_product.published.v1', 'catalog.travel_product.unpublished.v1',
              'cms.team_member.published.v1', 'cms.team_member.unpublished.v1',
              'cms.team_member.archived.v1', 'cms.team_member.reordered.v1')
          )
            AND status IN ('PENDING', 'RETRY_WAIT')
            AND available_at <= NOW()
            AND (lease_until IS NULL OR lease_until <= NOW())
          ORDER BY available_at, created_at
          FOR UPDATE SKIP LOCKED
          LIMIT 3
        )
        UPDATE outbox_messages AS message
        SET status = 'PROCESSING', lease_owner = ${this.workerId},
            lease_until = NOW() + INTERVAL '120 seconds',
            attempt_count = message.attempt_count + 1
        FROM candidates
        WHERE message.id = candidates.id
        RETURNING message.id, message.aggregate_type, message.aggregate_id,
                  message.event_type, message.payload, message.attempt_count
      `;
      await Promise.all(
        messages.map(async (message) => {
          try {
            await this.processMessage(message);
          } catch {
            this.logger.error(
              'Media cache invalidation message could not be finalized; message=' + message.id,
            );
          }
        }),
      );
    } finally {
      this.running = false;
    }
  }

  private async processMessage(message: ClaimedInvalidationMessage): Promise<void> {
    try {
      const assetIds = await this.resolveAssetIds(message);
      if (assetIds.length > 100) throw new Error('MEDIA_CACHE_INVALIDATION_ASSET_LIMIT_EXCEEDED');
      for (let offset = 0; offset < assetIds.length; offset += 10) {
        const batch = assetIds.slice(offset, offset + 10);
        await Promise.all(
          batch.map(async (mediaAssetId) => {
            const versions = await this.database.client.$queryRaw<VariantVersionRow[]>`
            SELECT storage_object_version FROM media_asset_variants
            WHERE media_asset_id = ${mediaAssetId}::uuid
            ORDER BY profile
          `;
            await this.gateway.invalidateMediaAsset({
              mediaAssetId,
              objectVersions: versions.map((row) => row.storage_object_version),
              idempotencyKey: 'media-cache-invalidation:' + message.id + ':' + mediaAssetId,
            });
          }),
        );
      }
      await this.database.client.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM outbox_messages
          WHERE id = ${message.id}::uuid AND status = 'PROCESSING' AND lease_owner = ${this.workerId}
          FOR UPDATE
        `;
        if (!locked[0]) return;
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: this.workerId,
          requestId: 'media-cache-invalidation:' + message.id,
          action: 'MEDIA_PUBLIC_CACHE_INVALIDATED',
          entityType: message.aggregate_type,
          entityId: message.aggregate_id,
          outcome: 'SUCCESS',
          reason:
            'Local public media is served without caching and with a live publication-state check',
          metadata: { eventType: message.event_type, affectedAssetCount: assetIds.length },
        });
        await tx.$executeRaw`
          UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(),
            lease_owner = NULL, lease_until = NULL, last_error = NULL
          WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}
        `;
      });
    } catch (error) {
      await this.retryOrDeadLetter(message, error);
    }
  }

  private async resolveAssetIds(message: ClaimedInvalidationMessage): Promise<string[]> {
    if (
      message.event_type === 'media.asset.public_delivery_approved.v1' ||
      message.event_type === 'media.asset.scan_state_changed.v1'
    ) {
      return [directAssetId(message)];
    }
    if (
      ![
        'cms.content.published.v1',
        'cms.content.unpublished.v1',
        'catalog.travel_product.published.v1',
        'catalog.travel_product.unpublished.v1',
        'cms.team_member.published.v1',
        'cms.team_member.unpublished.v1',
        'cms.team_member.archived.v1',
        'cms.team_member.reordered.v1',
      ].includes(message.event_type)
    ) {
      throw new Error('MEDIA_CACHE_EVENT_UNSUPPORTED');
    }
    if (message.aggregate_type === 'PAGE') {
      const rows = await this.database.client.$queryRaw<Array<{ media_asset_id: string }>>`
        SELECT DISTINCT association.media_asset_id
        FROM page_revision_media association
        INNER JOIN page_revisions revision ON revision.id = association.page_revision_id
        WHERE revision.page_id = ${message.aggregate_id}::uuid
        ORDER BY association.media_asset_id
      `;
      return rows.map((row) => row.media_asset_id);
    }
    if (message.aggregate_type === 'SITE_CONFIGURATION') {
      const rows = await this.database.client.$queryRaw<Array<{ media_asset_id: string }>>`
        SELECT DISTINCT association.media_asset_id
        FROM site_configuration_revision_media association
        INNER JOIN site_configuration_revisions revision ON revision.id = association.site_configuration_revision_id
        WHERE revision.site_configuration_id = ${message.aggregate_id}::uuid
        ORDER BY association.media_asset_id
      `;
      return rows.map((row) => row.media_asset_id);
    }
    if (
      message.aggregate_type === 'TRAVEL_PRODUCT' &&
      message.event_type.startsWith('catalog.travel_product.')
    ) {
      const rows = await this.database.client.$queryRaw<Array<{ media_asset_id: string }>>`
        SELECT DISTINCT association.media_asset_id
        FROM travel_product_revision_media association
        INNER JOIN travel_product_revisions revision ON revision.id = association.travel_product_revision_id
        WHERE revision.travel_product_id = ${message.aggregate_id}::uuid
        ORDER BY association.media_asset_id
      `;
      return rows.map((row) => row.media_asset_id);
    }
    if (
      message.aggregate_type === 'TEAM_MEMBER_PROFILE' &&
      message.event_type.startsWith('cms.team_member.')
    ) {
      const rows = await this.database.client.$queryRaw<Array<{ media_asset_id: string }>>`
        SELECT DISTINCT association.media_asset_id
        FROM team_member_profile_revision_media association
        INNER JOIN team_member_profile_revisions revision
          ON revision.id = association.team_member_profile_revision_id
        WHERE revision.team_member_profile_id = ${message.aggregate_id}::uuid
        ORDER BY association.media_asset_id
      `;
      return rows.map((row) => row.media_asset_id);
    }
    throw new Error('MEDIA_CACHE_EVENT_AGGREGATE_UNSUPPORTED');
  }

  private async retryOrDeadLetter(
    message: ClaimedInvalidationMessage,
    error: unknown,
  ): Promise<void> {
    const code = errorCode(error);
    const permanent = new Set([
      'MEDIA_CACHE_EVENT_INVALID',
      'MEDIA_CACHE_EVENT_UNSUPPORTED',
      'MEDIA_CACHE_EVENT_AGGREGATE_UNSUPPORTED',
      'MEDIA_CACHE_INVALIDATION_ASSET_LIMIT_EXCEEDED',
      'MEDIA_PUBLIC_DELIVERY_INVALID_REQUEST',
      'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE',
      'MEDIA_PUBLIC_DELIVERY_NOT_CONFIGURED',
      'MEDIA_PUBLIC_DELIVERY_REQUIRES_HTTPS',
      'MEDIA_PUBLIC_DELIVERY_REDIRECT_REJECTED',
    ]);
    const httpStatus = code.startsWith('MEDIA_PUBLIC_DELIVERY_HTTP_')
      ? code.slice('MEDIA_PUBLIC_DELIVERY_HTTP_'.length)
      : undefined;
    const permanentHttp =
      httpStatus !== undefined &&
      ['400', '401', '403', '404', '410', '413', '415', '422'].includes(httpStatus);
    const deadLetter = permanent.has(code) || permanentHttp || message.attempt_count >= 8;
    const delaySeconds = Math.min(3_600, 2 ** Math.min(message.attempt_count, 10));
    await this.database.client.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE outbox_messages SET status = ${deadLetter ? 'DEAD_LETTER' : 'RETRY_WAIT'},
          available_at = NOW() + (${delaySeconds} * INTERVAL '1 second'),
          lease_owner = NULL, lease_until = NULL, last_error = ${code},
          dead_lettered_at = CASE WHEN ${deadLetter} THEN NOW() ELSE NULL END
        WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}
      `;
      if (deadLetter) {
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: this.workerId,
          requestId: 'media-cache-invalidation:' + message.id,
          action: 'MEDIA_PUBLIC_CACHE_INVALIDATION_DEAD_LETTERED',
          entityType: message.aggregate_type,
          entityId: message.aggregate_id,
          outcome: 'FAILED',
          reason: 'Public cache invalidation exhausted its bounded retry policy',
          metadata: {
            eventType: message.event_type,
            errorCode: code,
            attemptCount: message.attempt_count,
          },
        });
      }
    });
    this.logger.warn(
      'Media cache invalidation attempt failed; message=' + message.id + '; code=' + code,
    );
  }
}
