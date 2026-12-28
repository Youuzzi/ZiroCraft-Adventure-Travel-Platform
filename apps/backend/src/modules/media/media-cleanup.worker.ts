import { HttpException, Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaCleanupDatabase } from './media-cleanup.database.js';
import type { MediaCleanupPrismaClient } from './media-cleanup.database.js';
import { MediaPublicDeliveryGateway } from './media-public-delivery.gateway.js';
import { MediaStorageGateway } from './media-storage.gateway.js';

interface Message {
  id: string;
  aggregate_id: string;
  payload: unknown;
  attempt_count: number;
}
interface Intent {
  id: string;
  status: string;
  uploaded_at: Date | null;
  claimed_at: Date | null;
  delete_reserved_at: Date | null;
  deleted_at: Date | null;
}
interface Asset {
  id: string;
  storage_key: string;
  storage_object_version: string | null;
  storage_delete_reserved_at: Date | null;
  storage_delete_started_at: Date | null;
  storage_deleted_at: Date | null;
}
interface Variant {
  storage_key: string;
  storage_object_version: string;
}
type CleanupExecutor = Pick<MediaCleanupPrismaClient, '$queryRaw' | '$executeRaw'>;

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
    : 'MEDIA_CLEANUP_ATTEMPT_FAILED';
}
function parseEvent(message: Message): { assetId: string; intentId: string } {
  const payload = message.payload;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    throw new Error('MEDIA_CLEANUP_EVENT_INVALID');
  const value = payload as Record<string, unknown>;
  if (
    Object.keys(value).sort().join(',') !== 'mediaAssetId,uploadIntentId' ||
    value.mediaAssetId !== message.aggregate_id ||
    !uuid.test(message.aggregate_id) ||
    typeof value.uploadIntentId !== 'string' ||
    !uuid.test(value.uploadIntentId)
  ) {
    throw new Error('MEDIA_CLEANUP_EVENT_INVALID');
  }
  return { assetId: message.aggregate_id, intentId: value.uploadIntentId };
}

@Injectable()
export class MediaCleanupWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaCleanupWorker.name);
  private readonly workerId = 'media-cleanup:' + randomUUID();
  private timer: NodeJS.Timeout | undefined;
  private enabled = false;
  private running = false;

  constructor(
    private readonly database: MediaCleanupDatabase,
    private readonly storage: MediaStorageGateway,
    private readonly delivery: MediaPublicDeliveryGateway,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (await isRuntimeMaintenanceActive()) {
      this.enabled = false;
      return;
    }
    const db = process.env.MEDIA_CLEANUP_DATABASE_URL?.trim();
    const storageUrl = process.env.MEDIA_STORAGE_GATEWAY_URL?.trim();
    const storageKey = process.env.MEDIA_STORAGE_GATEWAY_API_KEY?.trim();
    const deliveryUrl = process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_URL?.trim();
    const deliveryKey = process.env.MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY?.trim();
    const localStorage = process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() === 'local';
    if (!db && !storageUrl && !storageKey && !deliveryUrl && !deliveryKey && !localStorage) {
      this.logger.warn(
        'Media cleanup worker paused; dedicated database and runtime gateways are not configured',
      );
      return;
    }
    if (!db || (!localStorage && (!deliveryUrl || !deliveryKey || !storageUrl || !storageKey))) {
      throw new Error(
        'Media cleanup requires its dedicated database identity, storage credentials, and public-delivery credentials when using a provider adapter',
      );
    }
    await this.database.connect(db);
    this.enabled = true;
    this.timer = setInterval(() => {
      void this.processPendingBatch().catch(() => this.logger.error('Media cleanup batch failed'));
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
      await this.expireAuthorizedIntents();
      const messages = await this.database.client.$queryRaw<Message[]>`WITH candidates AS (
          SELECT id FROM outbox_messages
          WHERE event_type = 'media.asset.cleanup_candidate.requested.v1'
            AND status IN ('PENDING', 'RETRY_WAIT') AND available_at <= NOW()
            AND (lease_until IS NULL OR lease_until <= NOW())
          ORDER BY available_at, created_at FOR UPDATE SKIP LOCKED LIMIT 3
        )
        UPDATE outbox_messages message
        SET status = 'PROCESSING', lease_owner = ${this.workerId},
            lease_until = NOW() + INTERVAL '120 seconds', attempt_count = message.attempt_count + 1
        FROM candidates WHERE message.id = candidates.id
        RETURNING message.id, message.aggregate_id, message.payload, message.attempt_count`;
      await Promise.all(
        messages.map(async (message) => {
          try {
            await this.processMessage(message);
          } catch {
            this.logger.error('Media cleanup message finalization failed; message=' + message.id);
          }
        }),
      );
    } finally {
      this.running = false;
    }
  }

  private async expireAuthorizedIntents(): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      const expired = await tx.$queryRaw<
        Array<{ aggregate_id: string; payload: unknown }>
      >`WITH candidates AS (
          SELECT id, media_asset_id FROM media_asset_upload_intents
          WHERE status = 'AUTHORIZED' AND expires_at <= clock_timestamp()
          ORDER BY expires_at, created_at FOR UPDATE SKIP LOCKED LIMIT 20
        ), transitioned AS (
          UPDATE media_asset_upload_intents intent
          SET status = 'EXPIRED', updated_at = clock_timestamp()
          FROM candidates
          WHERE intent.id = candidates.id AND intent.status = 'AUTHORIZED'
          RETURNING intent.id, intent.media_asset_id
        )
        INSERT INTO outbox_messages (
          deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
        )
        SELECT
          'media.asset.cleanup_candidate:' || transitioned.id::text,
          'media.asset.cleanup_candidate.requested.v1', 1, 'MEDIA_ASSET', transitioned.media_asset_id,
          jsonb_build_object('mediaAssetId', transitioned.media_asset_id::text,
            'uploadIntentId', transitioned.id::text), 'PENDING'
        FROM transitioned
        ON CONFLICT (deduplication_key) DO NOTHING
        RETURNING aggregate_id, payload`;
      for (const row of expired) {
        const payload = row.payload as Record<string, unknown>;
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: this.workerId,
          requestId: 'media-cleanup-expire:' + String(payload.uploadIntentId),
          action: 'MEDIA_ASSET_UPLOAD_INTENT_EXPIRED',
          entityType: 'MEDIA_ASSET',
          entityId: row.aggregate_id,
          outcome: 'SUCCESS',
          reason:
            'Upload authorization expired without a verified completion; cleanup candidate was queued',
          metadata: { uploadIntentId: payload.uploadIntentId },
        });
      }
    });
  }

  private async processMessage(message: Message): Promise<void> {
    try {
      const event = parseEvent(message);
      const asset = await this.reserve(message, event.assetId, event.intentId);
      if (!asset) return;
      const variants = await this.database.client.$queryRaw<
        Variant[]
      >`SELECT storage_key, storage_object_version FROM media_asset_variants
          WHERE media_asset_id = ${event.assetId}::uuid ORDER BY profile`;
      if (!asset.storage_object_version) {
        if (variants.length > 0) throw new Error('MEDIA_CLEANUP_VARIANT_WITHOUT_SOURCE_VERSION');
        await this.storage.verifyObjectAbsent({ storageKey: asset.storage_key });
      }
      const versions = [
        ...new Set([
          ...(asset.storage_object_version ? [asset.storage_object_version] : []),
          ...variants.map((v) => v.storage_object_version),
        ]),
      ];
      if (versions.length > 0) {
        await this.delivery.invalidateMediaAsset({
          mediaAssetId: event.assetId,
          objectVersions: versions,
          idempotencyKey: 'media-cleanup-cache:' + message.id,
        });
      }
      await this.beginDelete(message, event.assetId, event.intentId);
      for (const variant of variants) {
        await this.storage.deleteObjectVersion({
          storageKey: variant.storage_key,
          objectVersion: variant.storage_object_version,
        });
      }
      if (asset.storage_object_version) {
        await this.storage.deleteObjectVersion({
          storageKey: asset.storage_key,
          objectVersion: asset.storage_object_version,
        });
      }
      await this.finish(message, event.assetId, event.intentId);
    } catch (error) {
      await this.retry(message, error);
    }
  }

  // Lock order: RetentionSubject -> LegalHoldSubject -> LegalHoldCase -> UploadIntent -> MediaAsset.
  private async validate(
    tx: CleanupExecutor,
    assetId: string,
    intentId: string,
  ): Promise<{ intent: Intent; asset: Asset } | null> {
    const subjects = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM retention_subjects
        WHERE subject_type = 'MEDIA_ASSET' AND subject_id = ${assetId}::uuid FOR UPDATE`;
    if (!subjects[0]) throw new Error('MEDIA_CLEANUP_RETENTION_UNASSIGNED');

    const holds = await tx.$queryRaw<
      Array<{ legal_hold_case_id: string }>
    >`SELECT legal_hold_case_id FROM legal_hold_subjects
        WHERE subject_id IN (${assetId}::uuid, ${intentId}::uuid) ORDER BY id FOR UPDATE`;
    const caseIds = [
      ...new Set(holds.map((row: { legal_hold_case_id: string }) => row.legal_hold_case_id)),
    ].sort();
    if (caseIds.length) {
      const cases = await tx.$queryRaw<
        Array<{ id: string; status: string; closed_at: Date | null }>
      >`SELECT id, status, closed_at FROM legal_hold_cases
          WHERE id = ANY(${caseIds}::uuid[]) ORDER BY id FOR UPDATE`;
      if (
        cases.length !== caseIds.length ||
        cases.some(
          (row: { status: string; closed_at: Date | null }) =>
            row.status !== 'CLOSED' || !row.closed_at,
        )
      ) {
        throw new Error('MEDIA_CLEANUP_LEGAL_HOLD_BLOCKED');
      }
    }

    const policies = await tx.$queryRaw<
      Array<{ eligible: boolean }>
    >`SELECT (p.data_category = 'MEDIA_ASSET' AND p.retention_action = 'DELETE'
          AND a.retained_until <= clock_timestamp()) AS eligible
        FROM retention_assignments a JOIN data_retention_policies p ON p.id = a.retention_policy_id
        WHERE a.retention_subject_id = ${subjects[0].id}::uuid
        ORDER BY a.retained_until DESC FOR UPDATE OF a`;
    if (!policies.length || policies.some((policy) => policy.eligible !== true)) {
      throw new Error('MEDIA_CLEANUP_RETENTION_NOT_ELAPSED');
    }

    const intents = await tx.$queryRaw<
      Intent[]
    >`SELECT id, status, uploaded_at, claimed_at, delete_reserved_at, deleted_at
        FROM media_asset_upload_intents
        WHERE id = ${intentId}::uuid AND media_asset_id = ${assetId}::uuid FOR UPDATE`;
    const intent = intents[0];
    if (!intent) throw new Error('MEDIA_CLEANUP_INTENT_NOT_FOUND');
    if (!['REVOKED', 'EXPIRED', 'DELETING'].includes(intent.status) || intent.claimed_at) {
      throw new Error('MEDIA_CLEANUP_INTENT_NOT_ORPHANED');
    }

    const assets = await tx.$queryRaw<
      Asset[]
    >`SELECT id, storage_key, storage_object_version, storage_delete_reserved_at,
              storage_delete_started_at, storage_deleted_at
        FROM media_assets WHERE id = ${assetId}::uuid FOR UPDATE`;
    const asset = assets[0];
    if (!asset) throw new Error('MEDIA_CLEANUP_ASSET_NOT_FOUND');
    if (Boolean(asset.storage_object_version) !== Boolean(intent.uploaded_at)) {
      throw new Error('MEDIA_CLEANUP_OBJECT_VERSION_PROVENANCE_MISMATCH');
    }
    if (asset.storage_deleted_at || intent.deleted_at) return null;

    // Re-read holds after the asset lock to close the concurrent hold-insert race.
    const lateHolds = await tx.$queryRaw<
      Array<{ legal_hold_case_id: string }>
    >`SELECT legal_hold_case_id FROM legal_hold_subjects
        WHERE subject_id IN (${assetId}::uuid, ${intentId}::uuid)`;
    const lateCaseIds = [
      ...new Set(lateHolds.map((row: { legal_hold_case_id: string }) => row.legal_hold_case_id)),
    ].sort();
    if (lateCaseIds.length) {
      const lateCases = await tx.$queryRaw<
        Array<{ id: string; status: string; closed_at: Date | null }>
      >`SELECT id, status, closed_at FROM legal_hold_cases WHERE id = ANY(${lateCaseIds}::uuid[])`;
      if (
        lateCases.length !== lateCaseIds.length ||
        lateCases.some(
          (row: { status: string; closed_at: Date | null }) =>
            row.status !== 'CLOSED' || !row.closed_at,
        )
      ) {
        throw new Error('MEDIA_CLEANUP_LEGAL_HOLD_BLOCKED');
      }
    }

    const refs = await tx.$queryRaw<Array<{ referenced: boolean }>>`SELECT (
        EXISTS (SELECT 1 FROM gallery_items WHERE media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM product_media WHERE media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM destination_media WHERE media_asset_id = ${assetId}::uuid AND media_purpose = 'CATALOG_CONTENT')
        OR EXISTS (SELECT 1 FROM page_revision_media WHERE media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM site_configuration_revision_media WHERE media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM travel_product_revision_media WHERE media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM team_member_profile_revision_media WHERE media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM payment_submissions WHERE proof_media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM refund_payouts WHERE proof_media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM expenses WHERE attachment_media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM payment_exception_resolutions WHERE proof_media_asset_id = ${assetId}::uuid)
        OR EXISTS (SELECT 1 FROM refund_payout_exceptions WHERE proof_media_asset_id = ${assetId}::uuid)
      ) AS referenced`;
    if (refs[0]?.referenced) throw new Error('MEDIA_CLEANUP_SOURCE_ASSOCIATION_EXISTS');
    return { intent, asset };
  }

  private async reserve(
    message: Message,
    assetId: string,
    intentId: string,
  ): Promise<Asset | null> {
    return this.database.client.$transaction(async (tx) => {
      const current = await this.validate(tx, assetId, intentId);
      if (!current) {
        await this.markProcessed(tx, message.id);
        return null;
      }
      if (!current.intent.delete_reserved_at) {
        await tx.$executeRaw`UPDATE media_asset_upload_intents
            SET status = 'DELETING', delete_reserved_at = clock_timestamp(), updated_at = clock_timestamp()
            WHERE id = ${intentId}::uuid AND status IN ('REVOKED', 'EXPIRED')`;
      }
      if (!current.asset.storage_delete_reserved_at) {
        await tx.$executeRaw`UPDATE media_assets SET storage_delete_reserved_at = clock_timestamp()
            WHERE id = ${assetId}::uuid AND storage_delete_reserved_at IS NULL`;
      }
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: this.workerId,
        requestId: 'media-cleanup-reserve:' + message.id,
        action: 'MEDIA_ASSET_STORAGE_DELETE_RESERVED',
        entityType: 'MEDIA_ASSET',
        entityId: assetId,
        outcome: 'SUCCESS',
        reason: 'Approved retention elapsed and orphan, association and legal-hold checks passed',
        metadata: { objectVersionPinned: true, uploadIntentId: intentId },
      });
      return current.asset;
    });
  }

  private async beginDelete(message: Message, assetId: string, intentId: string): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      const current = await this.validate(tx, assetId, intentId);
      if (
        !current ||
        !current.intent.delete_reserved_at ||
        !current.asset.storage_delete_reserved_at
      ) {
        throw new Error('MEDIA_CLEANUP_RESERVATION_MISSING');
      }
      if (!current.asset.storage_delete_started_at) {
        await tx.$executeRaw`UPDATE media_assets SET storage_delete_started_at = clock_timestamp()
            WHERE id = ${assetId}::uuid AND storage_delete_started_at IS NULL`;
      }
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: this.workerId,
        requestId: 'media-cleanup-start:' + message.id,
        action: 'MEDIA_ASSET_STORAGE_DELETE_STARTED',
        entityType: 'MEDIA_ASSET',
        entityId: assetId,
        outcome: 'SUCCESS',
        reason: 'Final eligibility checks passed before deleting exact pinned object versions',
        metadata: { objectVersionPinned: true, uploadIntentId: intentId },
      });
    });
  }

  private async finish(message: Message, assetId: string, intentId: string): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      const current = await this.validate(tx, assetId, intentId);
      if (!current || !current.asset.storage_delete_started_at)
        throw new Error('MEDIA_CLEANUP_DELETE_START_MISSING');
      await tx.$executeRaw`UPDATE media_asset_upload_intents
          SET status = 'DELETED', deleted_at = clock_timestamp(), updated_at = clock_timestamp()
          WHERE id = ${intentId}::uuid AND status = 'DELETING' AND delete_reserved_at IS NOT NULL`;
      await tx.$executeRaw`UPDATE media_assets SET storage_deleted_at = clock_timestamp()
          WHERE id = ${assetId}::uuid AND storage_delete_started_at IS NOT NULL AND storage_deleted_at IS NULL`;
      await this.audit.record(tx, {
        actorType: 'SYSTEM_WORKER',
        actorReference: this.workerId,
        requestId: 'media-cleanup-finish:' + message.id,
        action: 'MEDIA_ASSET_STORAGE_DELETE_COMPLETED',
        entityType: 'MEDIA_ASSET',
        entityId: assetId,
        outcome: 'SUCCESS',
        reason: 'Provider confirmed deletion of exact pinned source and derived versions',
        metadata: { objectVersionPinned: true, uploadIntentId: intentId },
      });
      await this.markProcessed(tx, message.id);
    });
  }

  private async markProcessed(tx: CleanupExecutor, messageId: string): Promise<void> {
    await tx.$executeRaw`UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(),
        lease_owner = NULL, lease_until = NULL, last_error = NULL
        WHERE id = ${messageId}::uuid AND lease_owner = ${this.workerId}`;
  }

  private async retry(message: Message, error: unknown): Promise<void> {
    const code = errorCode(error);
    const permanent = new Set([
      'MEDIA_CLEANUP_EVENT_INVALID',
      'MEDIA_CLEANUP_RETENTION_UNASSIGNED',
      'MEDIA_CLEANUP_LEGAL_HOLD_BLOCKED',
      'MEDIA_CLEANUP_RETENTION_NOT_ELAPSED',
      'MEDIA_CLEANUP_INTENT_NOT_FOUND',
      'MEDIA_CLEANUP_INTENT_NOT_ORPHANED',
      'MEDIA_CLEANUP_ASSET_NOT_FOUND',
      'MEDIA_CLEANUP_OBJECT_VERSION_UNPROVEN',
      'MEDIA_CLEANUP_VARIANT_WITHOUT_SOURCE_VERSION',
      'MEDIA_STORAGE_GATEWAY_OBJECT_ABSENCE_UNCONFIRMED',
      'MEDIA_CLEANUP_SOURCE_ASSOCIATION_EXISTS',
      'MEDIA_CLEANUP_RESERVATION_MISSING',
    ]);
    const dead = permanent.has(code) || message.attempt_count >= 8;
    const delay = Math.min(3600, 2 ** Math.min(message.attempt_count, 10));
    await this.database.client.$transaction(async (tx) => {
      await tx.$executeRaw`UPDATE outbox_messages SET status = ${dead ? 'DEAD_LETTER' : 'RETRY_WAIT'},
          available_at = NOW() + (${delay} * INTERVAL '1 second'),
          lease_owner = NULL, lease_until = NULL, last_error = ${code},
          dead_lettered_at = CASE WHEN ${dead} THEN NOW() ELSE NULL END
          WHERE id = ${message.id}::uuid AND lease_owner = ${this.workerId}`;
      if (dead)
        await this.audit.record(tx, {
          actorType: 'SYSTEM_WORKER',
          actorReference: this.workerId,
          requestId: 'media-cleanup:' + message.id,
          action: 'MEDIA_ASSET_CLEANUP_BLOCKED',
          entityType: 'MEDIA_ASSET',
          entityId: message.aggregate_id,
          outcome: 'FAILED',
          reason:
            'Cleanup failed closed because eligibility, provenance or safety checks did not pass',
          metadata: { errorCode: code, attemptCount: message.attempt_count },
        });
    });
    this.logger.warn('Media cleanup attempt failed; message=' + message.id + '; code=' + code);
  }
}
