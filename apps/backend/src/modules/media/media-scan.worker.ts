import { HttpException, Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaScannerDatabase } from './media-scanner.database.js';
import { MediaScannerGateway, mediaScannerIsConfigured } from './media-scanner.gateway.js';
import type { MediaScanResult, MediaScanStatus } from './media-scanner.gateway.js';

interface ClaimedMediaScan {
  id: string;
  aggregate_id: string;
  payload: unknown;
  attempt_count: number;
}
interface MediaAssetScanRow {
  id: string;
  storage_key: string;
  storage_object_version: string | null;
  mime_type: string;
  size_bytes: bigint;
  checksum: string;
  purpose: string;
  visibility: string;
  scan_status: string;
  storage_delete_reserved_at: Date | null;
  storage_delete_started_at: Date | null;
  storage_deleted_at: Date | null;
}

const terminalStatuses: MediaScanStatus[] = ['CLEAN', 'REJECTED', 'QUARANTINED'];

function scanEventAssetId(payload: unknown, aggregateId: string): string {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('MEDIA_SCAN_EVENT_INVALID');
  }
  const value = payload as Record<string, unknown>;
  if (Object.keys(value).length !== 1 || value.mediaAssetId !== aggregateId) {
    throw new Error('MEDIA_SCAN_EVENT_INVALID');
  }
  return aggregateId;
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
    ) {
      return response.code;
    }
  }
  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^[A-Z][0-9]{4}$/.test(error.code)
  ) {
    return error.code;
  }
  return error instanceof Error && /^[A-Z0-9_]{1,120}$/.test(error.message)
    ? error.message
    : 'MEDIA_SCAN_ATTEMPT_FAILED';
}

@Injectable()
export class MediaScanWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaScanWorker.name);
  private readonly workerId = 'media-scanner:' + randomUUID();
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private enabled = false;

  constructor(
    private readonly database: MediaScannerDatabase,
    private readonly scanner: MediaScannerGateway,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (await isRuntimeMaintenanceActive()) {
      this.enabled = false;
      return;
    }
    const configured = mediaScannerIsConfigured();
    const databaseUrl = process.env.MEDIA_SCANNER_DATABASE_URL?.trim();
    if (!configured && !databaseUrl) {
      this.logger.warn(
        'Media scan worker is paused; configure the dedicated scanner database identity and scanner gateway',
      );
      return;
    }
    if (!configured || !databaseUrl) {
      throw new Error(
        'MEDIA_SCANNER_DATABASE_URL and a complete scanner adapter configuration are required',
      );
    }

    await this.database.connect(databaseUrl);
    this.enabled = true;
    this.timer = setInterval(() => {
      void this.processPendingBatch().catch(() => this.logger.error('Media scan batch failed'));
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
      const claimed = await this.database.client.$queryRaw<ClaimedMediaScan[]>`
        WITH candidates AS (
          SELECT id FROM outbox_messages
          WHERE event_type = 'media.asset.scan_requested.v1'
            AND status IN ('PENDING', 'RETRY_WAIT')
            AND available_at <= NOW()
            AND (lease_until IS NULL OR lease_until <= NOW())
          ORDER BY available_at, created_at
          FOR UPDATE SKIP LOCKED
          LIMIT 10
        )
        UPDATE outbox_messages AS message
        SET status = 'PROCESSING', lease_owner = ${this.workerId},
            lease_until = NOW() + INTERVAL '45 seconds',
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
            this.logger.error('Media scan message could not be finalized; message=' + message.id);
          }
        }),
      );
    } finally {
      this.running = false;
    }
  }

  private async processMessage(message: ClaimedMediaScan): Promise<void> {
    try {
      const mediaAssetId = scanEventAssetId(message.payload, message.aggregate_id);
      const assets = await this.database.client.$queryRaw<MediaAssetScanRow[]>`
        SELECT id, storage_key, storage_object_version, mime_type, size_bytes, checksum,
               purpose, visibility, scan_status, storage_delete_reserved_at,
               storage_delete_started_at, storage_deleted_at
        FROM media_assets
        WHERE id = ${mediaAssetId}::uuid
        LIMIT 1
      `;
      const asset = assets[0];
      if (!asset) throw new Error('MEDIA_SCAN_ASSET_NOT_FOUND');

      if (terminalStatuses.includes(asset.scan_status as MediaScanStatus)) {
        await this.markProcessed(message.id);
        return;
      }
      if (
        asset.storage_delete_reserved_at ||
        asset.storage_delete_started_at ||
        asset.storage_deleted_at
      ) {
        await this.markCancelled(message.id);
        return;
      }
      if (asset.scan_status !== 'PENDING_SCAN') throw new Error('MEDIA_SCAN_STATE_INVALID');
      if (!asset.storage_object_version) throw new Error('MEDIA_SCAN_OBJECT_VERSION_MISSING');

      const sizeBytes = Number(asset.size_bytes);
      if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1)
        throw new Error('MEDIA_SCAN_ASSET_METADATA_INVALID');

      const result = await this.scanner.scanObject({
        storageKey: asset.storage_key,
        objectVersion: asset.storage_object_version,
        mimeType: asset.mime_type,
        sizeBytes,
        checksumSha256: asset.checksum,
      });
      await this.commitScanResult(message, asset, result);
    } catch (error) {
      await this.retryOrDeadLetter(message, error);
    }
  }

  private async commitScanResult(
    message: ClaimedMediaScan,
    snapshot: MediaAssetScanRow,
    result: MediaScanResult,
  ): Promise<void> {
    const db = this.database.client;
    await db.$transaction(async (tx) => {
      const messages = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM outbox_messages
        WHERE id = ${message.id}::uuid AND status = 'PROCESSING' AND lease_owner = ${this.workerId}
        FOR UPDATE
      `;
      if (!messages[0]) return;

      const assets = await tx.$queryRaw<MediaAssetScanRow[]>`
        SELECT id, storage_key, storage_object_version, mime_type, size_bytes, checksum,
               purpose, visibility, scan_status, storage_delete_reserved_at,
               storage_delete_started_at, storage_deleted_at
        FROM media_assets
        WHERE id = ${snapshot.id}::uuid
        FOR UPDATE
      `;
      const current = assets[0];
      if (!current) throw new Error('MEDIA_SCAN_ASSET_NOT_FOUND');
      if (current.storage_object_version !== snapshot.storage_object_version) {
        throw new Error('MEDIA_SCAN_OBJECT_VERSION_CHANGED');
      }
      if (terminalStatuses.includes(current.scan_status as MediaScanStatus)) {
        await tx.$executeRaw`
          UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(),
            lease_owner = NULL, lease_until = NULL, last_error = NULL
          WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}
        `;
        return;
      }
      if (current.scan_status !== 'PENDING_SCAN') throw new Error('MEDIA_SCAN_STATE_CHANGED');
      if (
        current.storage_delete_reserved_at ||
        current.storage_delete_started_at ||
        current.storage_deleted_at
      ) {
        await tx.$executeRaw`
          UPDATE outbox_messages SET status = 'CANCELLED',
            lease_owner = NULL, lease_until = NULL, last_error = NULL
          WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}
        `;
        return;
      }

      await tx.$executeRaw`
        UPDATE media_assets
        SET scan_status = ${result.status}, scanned_at = clock_timestamp(),
            scan_engine = ${result.engine}, scan_engine_version = ${result.engineVersion},
            scan_result_code = ${result.resultCode}
        WHERE id = ${current.id}::uuid AND storage_object_version = ${current.storage_object_version}
          AND scan_status = 'PENDING_SCAN'
      `;
      await tx.$executeRaw`
        INSERT INTO outbox_messages (
          deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
        ) VALUES (
          ${'media.asset.scan_state_changed:' + current.id + ':' + current.storage_object_version + ':' + result.status},
          'media.asset.scan_state_changed.v1', 1, 'MEDIA_ASSET', ${current.id}::uuid,
          jsonb_build_object('mediaAssetId', ${current.id}::text, 'fromStatus', 'PENDING_SCAN', 'toStatus', ${result.status}::text),
          'PENDING'
        )
        ON CONFLICT (deduplication_key) DO NOTHING
      `;
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: this.workerId,
        requestId: 'media-scan:' + message.id,
        action: 'MEDIA_ASSET_SCAN_COMPLETED',
        entityType: 'MEDIA_ASSET',
        entityId: current.id,
        outcome: 'SUCCESS',
        reason: 'Authenticated scanner returned a terminal result for the pinned object version',
        metadata: {
          scanStatus: result.status,
          scanEngine: result.engine,
          scanEngineVersion: result.engineVersion,
          scanResultCode: result.resultCode,
          objectVersionPinned: true,
        },
      });
      await tx.$executeRaw`
        UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(),
          lease_owner = NULL, lease_until = NULL, last_error = NULL
        WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}
      `;
    });
  }

  private async markProcessed(messageId: string): Promise<void> {
    await this.database.client.$executeRaw`
      UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(),
        lease_owner = NULL, lease_until = NULL, last_error = NULL
      WHERE id = ${messageId}::uuid AND lease_owner = ${this.workerId}
    `;
  }

  private async markCancelled(messageId: string): Promise<void> {
    await this.database.client.$executeRaw`
      UPDATE outbox_messages SET status = 'CANCELLED',
        lease_owner = NULL, lease_until = NULL, last_error = NULL
      WHERE id = ${messageId}::uuid AND lease_owner = ${this.workerId}
    `;
  }

  private async retryOrDeadLetter(message: ClaimedMediaScan, error: unknown): Promise<void> {
    const code = errorCode(error);
    const permanentFailures = new Set([
      'MEDIA_SCAN_EVENT_INVALID',
      'MEDIA_SCAN_ASSET_NOT_FOUND',
      'MEDIA_SCAN_STATE_INVALID',
      'MEDIA_SCAN_OBJECT_VERSION_MISSING',
      'MEDIA_SCAN_ASSET_METADATA_INVALID',
      'MEDIA_SCAN_OBJECT_VERSION_CHANGED',
      'MEDIA_SCAN_STATE_CHANGED',
      'MEDIA_SCANNER_INVALID_REQUEST',
      'MEDIA_SCANNER_INVALID_RESPONSE',
      'MEDIA_SCANNER_RESULT_MISMATCH',
      'MEDIA_SCANNER_NOT_CONFIGURED',
    ]);
    const scannerHttpStatus = code.startsWith('MEDIA_SCANNER_HTTP_')
      ? code.slice('MEDIA_SCANNER_HTTP_'.length)
      : undefined;
    const permanentScannerHttpFailure =
      scannerHttpStatus !== undefined &&
      ['400', '401', '403', '404', '410', '413', '415', '422'].includes(scannerHttpStatus);
    const deadLetter =
      permanentFailures.has(code) || permanentScannerHttpFailure || message.attempt_count >= 8;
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
          requestId: 'media-scan:' + message.id,
          action: 'MEDIA_ASSET_SCAN_DEAD_LETTERED',
          entityType: 'MEDIA_ASSET',
          entityId: message.aggregate_id,
          outcome: 'FAILED',
          reason: 'Media scan exhausted its bounded retry policy',
          metadata: { errorCode: code, attemptCount: message.attempt_count },
        });
      }
    });
    this.logger.warn('Media scan attempt failed; message=' + message.id + '; code=' + code);
  }
}
