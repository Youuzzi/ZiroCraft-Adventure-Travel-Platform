import { HttpException, Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaImageProcessingGateway } from './media-image-processing.gateway.js';
import type { SafeImageVariant } from './media-image-processing.gateway.js';
import { MediaVariantDatabase } from './media-variant.database.js';

interface ClaimedVariantMessage {
  id: string;
  aggregate_id: string;
  payload: unknown;
  attempt_count: number;
}
interface MediaVariantSource {
  id: string;
  storage_key: string;
  storage_object_version: string | null;
  mime_type: string;
  size_bytes: bigint;
  checksum: string;
  purpose: string;
  scan_status: string;
  storage_delete_reserved_at: Date | null;
  storage_delete_started_at: Date | null;
  storage_deleted_at: Date | null;
}
interface ExistingVariant {
  profile: SafeImageVariant['profile'];
  source_object_version: string;
  source_checksum: string;
  storage_key: string;
  storage_object_version: string;
  mime_type: SafeImageVariant['mimeType'];
  size_bytes: bigint;
  checksum: string;
  width: number;
  height: number;
}

function parseEvent(payload: unknown, aggregateId: string): string {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('MEDIA_VARIANT_EVENT_INVALID');
  }
  const value = payload as Record<string, unknown>;
  if (
    value.mediaAssetId !== aggregateId ||
    value.toStatus !== 'CLEAN' ||
    Object.keys(value).sort().join(',') !== 'fromStatus,mediaAssetId,toStatus' ||
    value.fromStatus !== 'PENDING_SCAN'
  ) {
    throw new Error('MEDIA_VARIANT_EVENT_INVALID');
  }
  return aggregateId;
}

function codeOf(error: unknown): string {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    if (
      response &&
      typeof response === 'object' &&
      'code' in response &&
      typeof response.code === 'string' &&
      /^[A-Z0-9_]{1,120}$/.test(response.code)
    ) {
      return response.code;
    }
  }
  return error instanceof Error && /^[A-Z0-9_]{1,120}$/.test(error.message)
    ? error.message
    : 'MEDIA_VARIANT_ATTEMPT_FAILED';
}

function toRows(variants: SafeImageVariant[]) {
  return variants.map((variant) => ({
    profile: variant.profile,
    storageKey: variant.storageKey,
    objectVersion: variant.objectVersion,
    mimeType: variant.mimeType,
    sizeBytes: variant.sizeBytes,
    checksumSha256: variant.checksumSha256,
    width: variant.width,
    height: variant.height,
  }));
}

@Injectable()
export class MediaVariantWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaVariantWorker.name);
  private readonly workerId = 'media-variant:' + randomUUID();
  private timer: NodeJS.Timeout | undefined;
  private enabled = false;
  private running = false;

  constructor(
    private readonly database: MediaVariantDatabase,
    private readonly processor: MediaImageProcessingGateway,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (await isRuntimeMaintenanceActive()) {
      this.enabled = false;
      return;
    }
    const databaseUrl = process.env.MEDIA_VARIANT_DATABASE_URL?.trim();
    const localStorage = process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() === 'local';
    if (!databaseUrl && !localStorage) {
      this.logger.warn(
        'Media variant worker is paused; configure local storage and its dedicated database identity',
      );
      return;
    }
    if (!databaseUrl)
      throw new Error(
        'MEDIA_VARIANT_DATABASE_URL is required when local image processing is enabled',
      );
    if (!localStorage)
      throw new Error('MEDIA_STORAGE_ADAPTER=local is required for the V1 image processing worker');
    await this.database.connect(databaseUrl);
    this.enabled = true;
    this.timer = setInterval(() => {
      void this.processPendingBatch().catch(() => this.logger.error('Media variant batch failed'));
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
      const claimed = await this.database.client.$queryRaw<ClaimedVariantMessage[]>`
        WITH candidates AS (
          SELECT id FROM outbox_messages
          WHERE event_type = 'media.asset.scan_state_changed.v1'
            AND payload->>'fromStatus' = 'PENDING_SCAN'
            AND payload->>'toStatus' = 'CLEAN'
            AND status IN ('PENDING', 'RETRY_WAIT')
            AND available_at <= NOW()
            AND (lease_until IS NULL OR lease_until <= NOW())
          ORDER BY available_at, created_at
          FOR UPDATE SKIP LOCKED
          LIMIT 5
        )
        UPDATE outbox_messages AS message
        SET status = 'PROCESSING', lease_owner = ${this.workerId},
            lease_until = NOW() + INTERVAL '90 seconds',
            attempt_count = message.attempt_count + 1
        FROM candidates
        WHERE message.id = candidates.id
        RETURNING message.id, message.aggregate_id, message.payload, message.attempt_count
      `;
      await Promise.all(
        claimed.map(async (message) => {
          try {
            await this.processMessage(message);
          } catch {
            this.logger.error(
              'Media variant message could not be finalized; message=' + message.id,
            );
          }
        }),
      );
    } finally {
      this.running = false;
    }
  }

  private async processMessage(message: ClaimedVariantMessage): Promise<void> {
    try {
      const mediaAssetId = parseEvent(message.payload, message.aggregate_id);
      const sources = await this.database.client.$queryRaw<MediaVariantSource[]>`
        SELECT id, storage_key, storage_object_version, mime_type, size_bytes, checksum,
               purpose, scan_status, storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at
        FROM media_assets WHERE id = ${mediaAssetId}::uuid LIMIT 1
      `;
      const source = sources[0];
      if (!source) throw new Error('MEDIA_VARIANT_SOURCE_NOT_FOUND');
      if (source.scan_status !== 'CLEAN') throw new Error('MEDIA_VARIANT_SOURCE_NOT_CLEAN');
      if (!['CMS_CONTENT', 'CATALOG_CONTENT'].includes(source.purpose))
        throw new Error('MEDIA_VARIANT_PURPOSE_INVALID');
      if (
        source.storage_delete_reserved_at ||
        source.storage_delete_started_at ||
        source.storage_deleted_at
      ) {
        await this.finishCancelled(message.id);
        return;
      }
      if (!source.storage_object_version) throw new Error('MEDIA_VARIANT_SOURCE_VERSION_MISSING');
      const sizeBytes = Number(source.size_bytes);
      if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1)
        throw new Error('MEDIA_VARIANT_SOURCE_METADATA_INVALID');

      const inspected = await this.processor.inspectAndCreateSafeVariants({
        storageKey: source.storage_key,
        objectVersion: source.storage_object_version,
        expectedMimeType: source.mime_type,
        expectedSizeBytes: sizeBytes,
        expectedChecksumSha256: source.checksum,
      });
      await this.commitVariants(message, source, toRows(inspected.variants));
    } catch (error) {
      await this.retryOrDeadLetter(message, error);
    }
  }

  private async commitVariants(
    message: ClaimedVariantMessage,
    snapshot: MediaVariantSource,
    variants: ReturnType<typeof toRows>,
  ): Promise<void> {
    const db = this.database.client;
    await db.$transaction(async (tx) => {
      const messages = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM outbox_messages
        WHERE id = ${message.id}::uuid AND status = 'PROCESSING' AND lease_owner = ${this.workerId}
        FOR UPDATE
      `;
      if (!messages[0]) return;
      const assets = await tx.$queryRaw<MediaVariantSource[]>`
        SELECT id, storage_key, storage_object_version, mime_type, size_bytes, checksum,
               purpose, scan_status, storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at
        FROM media_assets WHERE id = ${snapshot.id}::uuid FOR UPDATE
      `;
      const current = assets[0];
      if (!current) throw new Error('MEDIA_VARIANT_SOURCE_NOT_FOUND');
      if (
        current.storage_object_version !== snapshot.storage_object_version ||
        current.checksum !== snapshot.checksum ||
        current.storage_key !== snapshot.storage_key
      ) {
        throw new Error('MEDIA_VARIANT_SOURCE_CHANGED');
      }
      if (current.scan_status !== 'CLEAN') throw new Error('MEDIA_VARIANT_SOURCE_NOT_CLEAN');
      if (
        current.storage_delete_reserved_at ||
        current.storage_delete_started_at ||
        current.storage_deleted_at
      ) {
        await tx.$executeRaw`
          UPDATE outbox_messages SET status = 'CANCELLED', lease_owner = NULL, lease_until = NULL
          WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}
        `;
        return;
      }

      const existing = await tx.$queryRaw<ExistingVariant[]>`
        SELECT profile, source_object_version, source_checksum, storage_key, storage_object_version,
               mime_type, size_bytes, checksum, width, height
        FROM media_asset_variants WHERE media_asset_id = ${current.id}::uuid
        ORDER BY profile
      `;
      if (existing.length > 0) {
        const expected = [...variants].sort((a, b) => a.profile.localeCompare(b.profile));
        const actual = [...existing].sort((a, b) => a.profile.localeCompare(b.profile));
        const matches =
          actual.length === expected.length &&
          actual.every((row, index) => {
            const candidate = expected[index];
            return (
              candidate &&
              row.source_object_version === current.storage_object_version &&
              row.source_checksum === current.checksum &&
              row.profile === candidate.profile &&
              row.storage_key === candidate.storageKey &&
              row.storage_object_version === candidate.objectVersion &&
              row.mime_type === candidate.mimeType &&
              Number(row.size_bytes) === candidate.sizeBytes &&
              row.checksum === candidate.checksumSha256 &&
              row.width === candidate.width &&
              row.height === candidate.height
            );
          });
        if (!matches) throw new Error('MEDIA_VARIANT_EXISTING_METADATA_MISMATCH');
      } else {
        for (const variant of variants) {
          await tx.$executeRaw`
            INSERT INTO media_asset_variants (
              media_asset_id, profile, source_object_version, source_checksum, storage_key,
              storage_object_version, mime_type, size_bytes, checksum, width, height
            ) VALUES (
              ${current.id}::uuid, ${variant.profile}, ${current.storage_object_version},
              ${current.checksum}, ${variant.storageKey}, ${variant.objectVersion},
              ${variant.mimeType}, ${variant.sizeBytes}, ${variant.checksumSha256},
              ${variant.width}, ${variant.height}
            )
          `;
        }
      }
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: this.workerId,
        requestId: 'media-variant:' + message.id,
        action: 'MEDIA_ASSET_SAFE_VARIANTS_READY',
        entityType: 'MEDIA_ASSET',
        entityId: current.id,
        outcome: 'SUCCESS',
        reason: 'Safe image variants were created for the exact CLEAN source object version',
        metadata: {
          sourceVersionPinned: true,
          variantProfiles: ['PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY'],
        },
      });
      await tx.$executeRaw`
        UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(),
          lease_owner = NULL, lease_until = NULL, last_error = NULL
        WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}
      `;
    });
  }

  private async finishCancelled(messageId: string): Promise<void> {
    await this.database.client.$executeRaw`
      UPDATE outbox_messages SET status = 'CANCELLED', lease_owner = NULL, lease_until = NULL
      WHERE id = ${messageId}::uuid AND lease_owner = ${this.workerId}
    `;
  }

  private async retryOrDeadLetter(message: ClaimedVariantMessage, error: unknown): Promise<void> {
    const code = codeOf(error);
    const permanent = new Set([
      'MEDIA_VARIANT_EVENT_INVALID',
      'MEDIA_VARIANT_SOURCE_NOT_FOUND',
      'MEDIA_VARIANT_SOURCE_NOT_CLEAN',
      'MEDIA_VARIANT_PURPOSE_INVALID',
      'MEDIA_VARIANT_SOURCE_VERSION_MISSING',
      'MEDIA_VARIANT_SOURCE_METADATA_INVALID',
      'MEDIA_VARIANT_SOURCE_CHANGED',
      'MEDIA_VARIANT_EXISTING_METADATA_MISMATCH',
      'MEDIA_IMAGE_PROCESSING_INVALID_REQUEST',
      'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE',
      'MEDIA_IMAGE_PROCESSING_INVALID_IMAGE',
      'MEDIA_IMAGE_PROCESSING_PIXEL_LIMIT_EXCEEDED',
      'MEDIA_IMAGE_PROCESSING_SOURCE_MISMATCH',
      'MEDIA_IMAGE_PROCESSING_INPUT_TOO_LARGE',
      'MEDIA_STORAGE_GATEWAY_DERIVED_OBJECT_INVALID',
      'MEDIA_IMAGE_PROCESSING_NOT_CONFIGURED',
      'MEDIA_IMAGE_PROCESSING_REQUIRES_HTTPS',
    ]);
    const httpStatus = code.startsWith('MEDIA_IMAGE_PROCESSING_HTTP_')
      ? code.slice('MEDIA_IMAGE_PROCESSING_HTTP_'.length)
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
          requestId: 'media-variant:' + message.id,
          action: 'MEDIA_ASSET_VARIANT_DEAD_LETTERED',
          entityType: 'MEDIA_ASSET',
          entityId: message.aggregate_id,
          outcome: 'FAILED',
          reason: 'Safe variant processing exhausted its bounded retry policy',
          metadata: { errorCode: code, attemptCount: message.attempt_count },
        });
      }
    });
    this.logger.warn('Media variant attempt failed; message=' + message.id + '; code=' + code);
  }
}
