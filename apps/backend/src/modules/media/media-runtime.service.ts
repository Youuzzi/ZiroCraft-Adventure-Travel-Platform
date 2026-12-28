import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaStorageGateway } from './media-storage.gateway.js';
import type { MediaUploadTarget } from './media-storage.gateway.js';

type Executor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;

export interface MediaUploadIntentInput {
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
}
type NormalizedMediaUploadInput = MediaUploadIntentInput;

interface UploadIntentRow {
  id: string;
  status: string;
  expires_at: Date;
  is_expired: boolean;
  refund_payout_exception_id: string | null;
  refund_payout_attempt_id: string | null;
  payment_exception_return_payout_attempt_id: string | null;
  created_by_user_id: string | null;
}
interface MediaAssetRow {
  id: string;
  storage_key: string;
  original_filename: string;
  mime_type: string;
  size_bytes: bigint;
  checksum: string;
  purpose: string;
  visibility: string;
  scan_status: string;
  storage_object_version: string | null;
  storage_delete_reserved_at: Date | null;
  storage_delete_started_at: Date | null;
  storage_deleted_at: Date | null;
}
interface LockedUpload {
  intent: UploadIntentRow;
  asset: MediaAssetRow;
}
interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
  is_expired: boolean;
}
interface UploadIntentCreation {
  mediaAssetId: string;
  uploadIntentId: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  expiresAt: Date;
  created: boolean;
}

@Injectable()
export class MediaRuntimeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: MediaStorageGateway,
  ) {}

  createCmsUploadIntent(
    input: MediaUploadIntentInput,
    actor: string,
    idempotencyKey: string,
    ctx: AuditRequestContext,
  ) {
    return this.createDomainUploadIntent('CMS_CONTENT', input, actor, idempotencyKey, ctx);
  }

  createCatalogUploadIntent(
    input: MediaUploadIntentInput,
    actor: string,
    idempotencyKey: string,
    ctx: AuditRequestContext,
  ) {
    return this.createDomainUploadIntent('CATALOG_CONTENT', input, actor, idempotencyKey, ctx);
  }

  async issueRefundPayoutExceptionProofUploadTarget(
    input: {
      mediaAssetId: string;
      uploadIntentId: string;
      exceptionId: string;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      checksumSha256: string;
    },
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<MediaUploadTarget> {
    const creation = await this.prisma.$transaction(async (tx) => {
      const current = await this.loadLockedUpload(tx, input.mediaAssetId);
      if (
        current.intent.id !== input.uploadIntentId ||
        current.intent.refund_payout_exception_id !== input.exceptionId ||
        current.intent.status !== 'AUTHORIZED' ||
        current.intent.is_expired ||
        current.asset.purpose !== 'REFUND_PROOF' ||
        current.asset.visibility !== 'RESTRICTED' ||
        current.asset.storage_key !== input.storageKey ||
        current.asset.mime_type !== input.mimeType ||
        Number(current.asset.size_bytes) !== input.sizeBytes ||
        current.asset.checksum !== input.checksumSha256.toLowerCase() ||
        current.asset.storage_object_version !== null ||
        current.asset.storage_delete_reserved_at !== null ||
        current.asset.storage_delete_started_at !== null ||
        current.asset.storage_deleted_at !== null
      ) {
        throw new ConflictException({ code: 'REFUND_PROOF_UPLOAD_INTENT_NOT_ISSUABLE' });
      }
      return {
        mediaAssetId: input.mediaAssetId,
        uploadIntentId: input.uploadIntentId,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256.toLowerCase(),
        expiresAt: current.intent.expires_at,
        created: true,
      };
    });

    try {
      return await this.storage.createUploadTarget({
        storageKey: creation.storageKey,
        mimeType: creation.mimeType,
        sizeBytes: creation.sizeBytes,
        checksumSha256: creation.checksumSha256,
        expiresAt: creation.expiresAt.toISOString(),
      });
    } catch (error) {
      try {
        await this.revokeFailedUploadTarget(creation, actor, ctx);
      } catch {
        throw new ServiceUnavailableException({
          code: 'MEDIA_UPLOAD_TARGET_AND_REVOCATION_FAILED',
        });
      }
      throw error;
    }
  }

  async issueRefundPayoutAttemptProofUploadTarget(
    input: {
      mediaAssetId: string;
      uploadIntentId: string;
      attemptId: string;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      checksumSha256: string;
    },
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<MediaUploadTarget> {
    const creation = await this.prisma.$transaction(async (tx) => {
      const current = await this.loadLockedUpload(tx, input.mediaAssetId);
      if (
        current.intent.id !== input.uploadIntentId ||
        current.intent.refund_payout_attempt_id !== input.attemptId ||
        current.intent.status !== 'AUTHORIZED' ||
        current.intent.is_expired ||
        current.asset.purpose !== 'REFUND_PROOF' ||
        current.asset.visibility !== 'RESTRICTED' ||
        current.asset.storage_key !== input.storageKey ||
        current.asset.mime_type !== input.mimeType ||
        !['image/jpeg', 'image/png'].includes(input.mimeType) ||
        Number(current.asset.size_bytes) !== input.sizeBytes ||
        current.asset.checksum !== input.checksumSha256.toLowerCase() ||
        current.asset.storage_object_version !== null ||
        current.asset.storage_delete_reserved_at !== null ||
        current.asset.storage_delete_started_at !== null ||
        current.asset.storage_deleted_at !== null
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_UPLOAD_INTENT_NOT_ISSUABLE' });
      }
      return {
        mediaAssetId: input.mediaAssetId,
        uploadIntentId: input.uploadIntentId,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256.toLowerCase(),
        expiresAt: current.intent.expires_at,
      };
    });
    try {
      return await this.storage.createUploadTarget({
        storageKey: creation.storageKey,
        mimeType: creation.mimeType,
        sizeBytes: creation.sizeBytes,
        checksumSha256: creation.checksumSha256,
        expiresAt: creation.expiresAt.toISOString(),
      });
    } catch (error) {
      try {
        await this.revokeFailedUploadTarget({ ...creation, created: true }, actor, ctx);
      } catch {
        throw new ServiceUnavailableException({
          code: 'MEDIA_UPLOAD_TARGET_AND_REVOCATION_FAILED',
        });
      }
      throw error;
    }
  }

  async issuePaymentExceptionReturnPayoutProofUploadTarget(
    input: {
      mediaAssetId: string;
      uploadIntentId: string;
      attemptId: string;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      checksumSha256: string;
    },
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<MediaUploadTarget> {
    const creation = await this.prisma.$transaction(async (tx) => {
      const current = await this.loadLockedUpload(tx, input.mediaAssetId);
      if (
        current.intent.id !== input.uploadIntentId ||
        current.intent.payment_exception_return_payout_attempt_id !== input.attemptId ||
        current.intent.status !== 'AUTHORIZED' ||
        current.intent.is_expired ||
        current.asset.purpose !== 'REFUND_PROOF' ||
        current.asset.visibility !== 'RESTRICTED' ||
        current.asset.storage_key !== input.storageKey ||
        current.asset.mime_type !== input.mimeType ||
        !['image/jpeg', 'image/png'].includes(input.mimeType) ||
        Number(current.asset.size_bytes) !== input.sizeBytes ||
        current.asset.checksum !== input.checksumSha256.toLowerCase() ||
        current.asset.storage_object_version !== null ||
        current.asset.storage_delete_reserved_at !== null ||
        current.asset.storage_delete_started_at !== null ||
        current.asset.storage_deleted_at !== null
      ) {
        throw new ConflictException({
          code: 'PAYMENT_EXCEPTION_RETURN_PROOF_UPLOAD_INTENT_NOT_ISSUABLE',
        });
      }
      return {
        mediaAssetId: input.mediaAssetId,
        uploadIntentId: input.uploadIntentId,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256.toLowerCase(),
        expiresAt: current.intent.expires_at,
        created: true,
      };
    });

    try {
      return await this.storage.createUploadTarget({
        storageKey: creation.storageKey,
        mimeType: creation.mimeType,
        sizeBytes: creation.sizeBytes,
        checksumSha256: creation.checksumSha256,
        expiresAt: creation.expiresAt.toISOString(),
      });
    } catch (error) {
      try {
        await this.revokeFailedUploadTarget(creation, actor, ctx);
      } catch {
        throw new ServiceUnavailableException({
          code: 'MEDIA_UPLOAD_TARGET_AND_REVOCATION_FAILED',
        });
      }
      throw error;
    }
  }

  private async createDomainUploadIntent(
    purpose: 'CMS_CONTENT' | 'CATALOG_CONTENT',
    input: MediaUploadIntentInput,
    actor: string,
    rawIdempotencyKey: string,
    ctx: AuditRequestContext,
  ): Promise<{
    mediaAssetId: string;
    uploadIntentId: string;
    uploadTarget: MediaUploadTarget;
    uploadExpiresAt: string;
    replayed: boolean;
  }> {
    const normalized = this.normalizeUploadInput(input);
    const idempotencyKey = rawIdempotencyKey.trim();
    if (
      !idempotencyKey ||
      idempotencyKey.length > 200 ||
      /[\u0000-\u001f\u007f]/.test(idempotencyKey)
    ) {
      throw new BadRequestException({ code: 'INVALID_IDEMPOTENCY_KEY' });
    }

    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          actor,
          purpose,
          visibility: 'PRIVATE',
          ...normalized,
        }),
      )
      .digest('hex');
    const creation = await this.prisma.$transaction((tx) =>
      this.reserveUploadIntent(tx, purpose, normalized, actor, idempotencyKey, requestHash, ctx),
    );

    let uploadTarget: MediaUploadTarget;
    try {
      uploadTarget = await this.storage.createUploadTarget({
        storageKey: creation.storageKey,
        mimeType: creation.mimeType,
        sizeBytes: creation.sizeBytes,
        checksumSha256: creation.checksumSha256,
        expiresAt: creation.expiresAt.toISOString(),
      });
    } catch (error) {
      if (creation.created) {
        try {
          await this.revokeFailedUploadTarget(creation, actor, ctx);
        } catch {
          throw new ServiceUnavailableException({
            code: 'MEDIA_UPLOAD_TARGET_AND_REVOCATION_FAILED',
          });
        }
      }
      throw error;
    }

    return {
      mediaAssetId: creation.mediaAssetId,
      uploadIntentId: creation.uploadIntentId,
      uploadTarget,
      uploadExpiresAt: uploadTarget.expiresAt,
      replayed: !creation.created,
    };
  }

  private normalizeUploadInput(input: MediaUploadIntentInput): NormalizedMediaUploadInput {
    const originalFilename = input.originalFilename?.trim() ?? '';
    const mimeType = input.mimeType?.trim().toLowerCase() ?? '';
    const checksumSha256 = input.checksumSha256?.trim().toLowerCase() ?? '';
    if (
      !originalFilename ||
      originalFilename.length > 255 ||
      /[\u0000-\u001f\u007f/\\]/.test(originalFilename) ||
      originalFilename === '.' ||
      originalFilename === '..'
    ) {
      throw new BadRequestException({ code: 'INVALID_MEDIA_FILENAME' });
    }
    if (!['image/jpeg', 'image/png'].includes(mimeType)) {
      throw new BadRequestException({ code: 'MEDIA_MIME_TYPE_NOT_ALLOWED' });
    }
    if (
      !Number.isSafeInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > 10 * 1024 * 1024
    ) {
      throw new BadRequestException({ code: 'MEDIA_SIZE_NOT_ALLOWED' });
    }
    if (!/^[a-f0-9]{64}$/.test(checksumSha256)) {
      throw new BadRequestException({ code: 'MEDIA_CHECKSUM_INVALID' });
    }
    return { originalFilename, mimeType, sizeBytes: input.sizeBytes, checksumSha256 };
  }

  private async reserveUploadIntent(
    tx: Executor,
    purpose: 'CMS_CONTENT' | 'CATALOG_CONTENT',
    input: NormalizedMediaUploadInput,
    actor: string,
    idempotencyKey: string,
    requestHash: string,
    ctx: AuditRequestContext,
  ): Promise<UploadIntentCreation> {
    const scope = 'media.upload-intent:' + purpose + ':' + actor;
    const mediaAssetId = randomUUID();
    const uploadIntentId = randomUUID();
    const storageKey = 'private/quarantine/' + purpose.toLowerCase() + '/' + mediaAssetId;

    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, expires_at)
       VALUES ($1, $2, $3, $4::uuid, clock_timestamp() + INTERVAL '24 hours')
       ON CONFLICT (scope, idempotency_key) DO NOTHING
       RETURNING id`,
      scope,
      idempotencyKey,
      requestHash,
      mediaAssetId,
    );

    if (inserted[0]) {
      await tx.$executeRawUnsafe(
        `INSERT INTO media_assets (
           id, storage_key, original_filename, mime_type, size_bytes, checksum,
           purpose, visibility, scan_status, uploaded_by_user_id
         ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, 'PRIVATE', 'PENDING_SCAN', $8::uuid)`,
        mediaAssetId,
        storageKey,
        input.originalFilename,
        input.mimeType,
        input.sizeBytes,
        input.checksumSha256,
        purpose,
        actor,
      );
      const intentRows = await tx.$queryRawUnsafe<UploadIntentRow[]>(
        `INSERT INTO media_asset_upload_intents (
           id, media_asset_id, purpose, status, expires_at, created_by_user_id
         ) VALUES (
           $1::uuid, $2::uuid, $3, 'AUTHORIZED', clock_timestamp() + INTERVAL '15 minutes', $4::uuid
         )
         RETURNING id, status, expires_at, expires_at <= clock_timestamp() AS is_expired`,
        uploadIntentId,
        mediaAssetId,
        purpose,
        actor,
      );
      if (!intentRows[0])
        throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_CREATE_FAILED' });

      await tx.$executeRawUnsafe(
        `INSERT INTO outbox_messages (
           deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
         ) VALUES (
           $1, 'media.asset.upload_authorized.v1', 1, 'MEDIA_ASSET', $2::uuid,
           jsonb_build_object('mediaAssetId', $2::text, 'uploadIntentId', $3::text), 'PENDING'
         )
         ON CONFLICT (deduplication_key) DO NOTHING`,
        'media.asset.upload_authorized:' + uploadIntentId,
        mediaAssetId,
        uploadIntentId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'MEDIA_ASSET_UPLOAD_AUTHORIZED',
        entityType: 'MEDIA_ASSET',
        entityId: mediaAssetId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Authorized private quarantine upload intent',
        metadata: { purpose, mimeType: input.mimeType, sizeBytes: input.sizeBytes },
      });
      return {
        mediaAssetId,
        uploadIntentId,
        storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256,
        expiresAt: intentRows[0].expires_at,
        created: true,
      };
    }

    const existingKeys = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      `SELECT request_hash, response_reference, expires_at <= clock_timestamp() AS is_expired
       FROM idempotency_records
       WHERE scope = $1 AND idempotency_key = $2
       FOR UPDATE`,
      scope,
      idempotencyKey,
    );
    const existingKey = existingKeys[0];
    if (!existingKey) throw new ConflictException({ code: 'IDEMPOTENCY_RECORD_UNAVAILABLE' });
    if (existingKey.is_expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (existingKey.request_hash !== requestHash) {
      throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    }

    const existing = await this.loadLockedUpload(tx, existingKey.response_reference);
    if (
      existing.intent.status !== 'AUTHORIZED' ||
      existing.intent.is_expired ||
      existing.asset.storage_object_version !== null ||
      existing.asset.storage_delete_reserved_at !== null ||
      existing.asset.storage_delete_started_at !== null ||
      existing.asset.storage_deleted_at !== null
    ) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_NOT_REPLAYABLE' });
    }
    if (
      existing.asset.purpose !== purpose ||
      existing.asset.visibility !== 'PRIVATE' ||
      existing.asset.original_filename !== input.originalFilename ||
      existing.asset.mime_type !== input.mimeType ||
      Number(existing.asset.size_bytes) !== input.sizeBytes ||
      existing.asset.checksum !== input.checksumSha256
    ) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_METADATA_CONFLICT' });
    }

    return {
      mediaAssetId: existing.asset.id,
      uploadIntentId: existing.intent.id,
      storageKey: existing.asset.storage_key,
      mimeType: existing.asset.mime_type,
      sizeBytes: input.sizeBytes,
      checksumSha256: existing.asset.checksum,
      expiresAt: existing.intent.expires_at,
      created: false,
    };
  }

  private async revokeFailedUploadTarget(
    creation: UploadIntentCreation,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.loadLockedUpload(tx, creation.mediaAssetId);
      if (current.intent.status !== 'AUTHORIZED') return;
      await tx.$executeRawUnsafe(
        `UPDATE media_asset_upload_intents SET status = 'REVOKED', updated_at = clock_timestamp()
         WHERE id = $1::uuid AND status = 'AUTHORIZED'`,
        current.intent.id,
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO outbox_messages (
           deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
         ) VALUES (
           $1, 'media.asset.cleanup_candidate.requested.v1', 1, 'MEDIA_ASSET', $2::uuid,
           jsonb_build_object('mediaAssetId', $2::text, 'uploadIntentId', $3::text), 'PENDING'
         )
         ON CONFLICT (deduplication_key) DO NOTHING`,
        'media.asset.cleanup_candidate:' + creation.mediaAssetId,
        creation.mediaAssetId,
        creation.uploadIntentId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'MEDIA_ASSET_UPLOAD_TARGET_FAILED',
        entityType: 'MEDIA_ASSET',
        entityId: creation.mediaAssetId,
        outcome: 'FAILED',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Storage upload target could not be issued; intent revoked and cleanup queued',
        metadata: { purpose: current.asset.purpose },
      });
    });
  }

  async completeCmsUpload(
    mediaAssetId: string,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{
    mediaAssetId: string;
    uploadStatus: 'UPLOADED';
    scanStatus: string;
    replayed: boolean;
  }> {
    return this.completeVerifiedUpload(mediaAssetId, actor, ctx, 'CMS_CONTENT');
  }

  async completeCatalogUpload(
    mediaAssetId: string,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{
    mediaAssetId: string;
    uploadStatus: 'UPLOADED';
    scanStatus: string;
    replayed: boolean;
  }> {
    return this.completeVerifiedUpload(mediaAssetId, actor, ctx, 'CATALOG_CONTENT');
  }

  async completeRefundPayoutExceptionProofUpload(
    mediaAssetId: string,
    exceptionId: string,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{
    mediaAssetId: string;
    uploadStatus: 'UPLOADED';
    scanStatus: string;
    replayed: boolean;
  }> {
    return this.completeVerifiedUpload(mediaAssetId, actor, ctx, 'REFUND_PROOF', exceptionId);
  }

  async completeRefundPayoutAttemptProofUpload(
    mediaAssetId: string,
    attemptId: string,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{
    mediaAssetId: string;
    uploadStatus: 'UPLOADED';
    scanStatus: string;
    replayed: boolean;
  }> {
    return this.completeVerifiedUpload(
      mediaAssetId,
      actor,
      ctx,
      'REFUND_PAYOUT_ATTEMPT_PROOF',
      attemptId,
    );
  }

  async completePaymentExceptionReturnPayoutProofUpload(
    mediaAssetId: string,
    attemptId: string,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{
    mediaAssetId: string;
    uploadStatus: 'UPLOADED';
    scanStatus: string;
    replayed: boolean;
  }> {
    return this.completeVerifiedUpload(
      mediaAssetId,
      actor,
      ctx,
      'PAYMENT_EXCEPTION_RETURN_PROOF',
      attemptId,
    );
  }

  private async completeVerifiedUpload(
    mediaAssetId: string,
    actor: string,
    ctx: AuditRequestContext,
    domain:
      | 'CMS_CONTENT'
      | 'CATALOG_CONTENT'
      | 'REFUND_PROOF'
      | 'REFUND_PAYOUT_ATTEMPT_PROOF'
      | 'PAYMENT_EXCEPTION_RETURN_PROOF',
    exceptionId?: string,
  ): Promise<{
    mediaAssetId: string;
    uploadStatus: 'UPLOADED';
    scanStatus: string;
    replayed: boolean;
  }> {
    const initial = await this.prisma.$transaction((tx) => this.loadLockedUpload(tx, mediaAssetId));
    if (domain === 'CMS_CONTENT' || domain === 'CATALOG_CONTENT')
      this.assertCompletable(initial, domain, actor);
    else if (domain === 'REFUND_PROOF') this.assertRefundProofCompletable(initial, exceptionId);
    else if (domain === 'REFUND_PAYOUT_ATTEMPT_PROOF')
      this.assertRefundPayoutAttemptProofCompletable(initial, exceptionId);
    else this.assertPaymentExceptionReturnProofCompletable(initial, exceptionId);

    if (initial.intent.status === 'UPLOADED') {
      return {
        mediaAssetId: initial.asset.id,
        uploadStatus: 'UPLOADED',
        scanStatus: initial.asset.scan_status,
        replayed: true,
      };
    }

    const sizeBytes = Number(initial.asset.size_bytes);
    if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1) {
      throw new ConflictException({ code: 'MEDIA_ASSET_METADATA_INVALID' });
    }

    // Provider I/O is intentionally outside the PostgreSQL transaction.
    const verified = await this.storage.verifyUploadedObject({
      storageKey: initial.asset.storage_key,
      expectedSizeBytes: sizeBytes,
      expectedMimeType: initial.asset.mime_type,
      expectedChecksumSha256: initial.asset.checksum,
    });

    return this.prisma.$transaction(async (tx) => {
      const current = await this.loadLockedUpload(tx, mediaAssetId);
      if (domain === 'CMS_CONTENT' || domain === 'CATALOG_CONTENT')
        this.assertCompletable(current, domain, actor);
      else if (domain === 'REFUND_PROOF') this.assertRefundProofCompletable(current, exceptionId);
      else if (domain === 'REFUND_PAYOUT_ATTEMPT_PROOF')
        this.assertRefundPayoutAttemptProofCompletable(current, exceptionId);
      else this.assertPaymentExceptionReturnProofCompletable(current, exceptionId);

      if (current.intent.status === 'UPLOADED') {
        if (current.asset.storage_object_version !== verified.objectVersion) {
          throw new ConflictException({ code: 'MEDIA_UPLOAD_COMPLETION_VERSION_CONFLICT' });
        }
        return {
          mediaAssetId: current.asset.id,
          uploadStatus: 'UPLOADED' as const,
          scanStatus: current.asset.scan_status,
          replayed: true,
        };
      }

      if (current.asset.storage_object_version !== null) {
        throw new ConflictException({ code: 'MEDIA_ASSET_OBJECT_VERSION_ALREADY_PINNED' });
      }

      const pinned = await tx.$executeRawUnsafe(
        `UPDATE media_assets
         SET storage_object_version = $2
         WHERE id = $1::uuid AND storage_object_version IS NULL
           AND storage_delete_reserved_at IS NULL AND storage_delete_started_at IS NULL
           AND storage_deleted_at IS NULL`,
        mediaAssetId,
        verified.objectVersion,
      );
      if (pinned !== 1)
        throw new ConflictException({ code: 'MEDIA_ASSET_NOT_AVAILABLE_FOR_UPLOAD' });

      const completed = await tx.$executeRawUnsafe(
        `UPDATE media_asset_upload_intents
         SET status = 'UPLOADED', uploaded_at = clock_timestamp(), updated_at = clock_timestamp()
         WHERE id = $1::uuid AND status = 'AUTHORIZED'`,
        current.intent.id,
      );
      if (completed !== 1)
        throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_NOT_COMPLETABLE' });
      const deduplicationKey =
        'media.asset.scan_requested:' + mediaAssetId + ':' + verified.objectVersion;
      await tx.$executeRawUnsafe(
        `INSERT INTO outbox_messages (
           deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
         ) VALUES (
           $1, 'media.asset.scan_requested.v1', 1, 'MEDIA_ASSET', $2::uuid,
           jsonb_build_object('mediaAssetId', $2::text), 'PENDING'
         )
         ON CONFLICT (deduplication_key) DO NOTHING`,
        deduplicationKey,
        mediaAssetId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'MEDIA_ASSET_UPLOAD_COMPLETED',
        entityType: 'MEDIA_ASSET',
        entityId: mediaAssetId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Server verified upload and pinned immutable object version',
        metadata: {
          purpose: current.asset.purpose,
          objectVersionPinned: true,
          scanStatus: current.asset.scan_status,
        },
      });

      return {
        mediaAssetId,
        uploadStatus: 'UPLOADED' as const,
        scanStatus: current.asset.scan_status,
        replayed: false,
      };
    });
  }

  private async loadLockedUpload(tx: Executor, mediaAssetId: string): Promise<LockedUpload> {
    // Canonical lock order: UploadIntent, then MediaAsset. No network I/O occurs while locked.
    const intents = await tx.$queryRawUnsafe<UploadIntentRow[]>(
      `SELECT id, status, expires_at, expires_at <= clock_timestamp() AS is_expired,
              refund_payout_exception_id, refund_payout_attempt_id, payment_exception_return_payout_attempt_id, created_by_user_id
       FROM media_asset_upload_intents
       WHERE media_asset_id = $1::uuid
       FOR UPDATE`,
      mediaAssetId,
    );
    if (!intents[0]) throw new NotFoundException({ code: 'MEDIA_UPLOAD_INTENT_NOT_FOUND' });

    const assets = await tx.$queryRawUnsafe<MediaAssetRow[]>(
      `SELECT id, storage_key, original_filename, mime_type, size_bytes, checksum,
              purpose, visibility, scan_status, storage_object_version,
              storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at
       FROM media_assets
       WHERE id = $1::uuid
       FOR UPDATE`,
      mediaAssetId,
    );
    if (!assets[0]) throw new NotFoundException({ code: 'MEDIA_ASSET_NOT_FOUND' });
    return { intent: intents[0], asset: assets[0] };
  }

  private assertRefundProofCompletable(upload: LockedUpload, exceptionId?: string): void {
    if (
      !exceptionId ||
      upload.asset.purpose !== 'REFUND_PROOF' ||
      upload.asset.visibility !== 'RESTRICTED' ||
      upload.intent.refund_payout_exception_id !== exceptionId
    ) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.intent.is_expired) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_EXPIRED' });
    }
    if (upload.intent.status !== 'AUTHORIZED' && upload.intent.status !== 'UPLOADED') {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_NOT_COMPLETABLE' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.storage_object_version !== null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_OBJECT_VERSION_ALREADY_PINNED' });
    }
    if (
      upload.asset.storage_delete_reserved_at !== null ||
      upload.asset.storage_delete_started_at !== null ||
      upload.asset.storage_deleted_at !== null
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_STORAGE_DELETION_RESERVED' });
    }
    const sizeBytes = Number(upload.asset.size_bytes);
    if (
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > 10 * 1024 * 1024 ||
      !['image/jpeg', 'image/png'].includes(upload.asset.mime_type) ||
      !/^[a-f0-9]{64}$/i.test(upload.asset.checksum)
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_METADATA_INVALID' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.scan_status !== 'PENDING_SCAN') {
      throw new ConflictException({ code: 'MEDIA_ASSET_SCAN_STATE_INVALID' });
    }
    if (upload.intent.status === 'UPLOADED' && upload.asset.storage_object_version === null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_PINNED_VERSION_MISSING' });
    }
  }

  private assertRefundPayoutAttemptProofCompletable(
    upload: LockedUpload,
    attemptId?: string,
  ): void {
    if (
      !attemptId ||
      upload.asset.purpose !== 'REFUND_PROOF' ||
      upload.asset.visibility !== 'RESTRICTED' ||
      upload.intent.refund_payout_attempt_id !== attemptId
    ) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.intent.is_expired) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_EXPIRED' });
    }
    if (upload.intent.status !== 'AUTHORIZED' && upload.intent.status !== 'UPLOADED') {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_NOT_COMPLETABLE' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.storage_object_version !== null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_OBJECT_VERSION_ALREADY_PINNED' });
    }
    if (
      upload.asset.storage_delete_reserved_at !== null ||
      upload.asset.storage_delete_started_at !== null ||
      upload.asset.storage_deleted_at !== null
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_STORAGE_DELETION_RESERVED' });
    }
    const sizeBytes = Number(upload.asset.size_bytes);
    if (
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > 10 * 1024 * 1024 ||
      !['image/jpeg', 'image/png'].includes(upload.asset.mime_type) ||
      !/^[a-f0-9]{64}$/i.test(upload.asset.checksum)
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_METADATA_INVALID' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.scan_status !== 'PENDING_SCAN') {
      throw new ConflictException({ code: 'MEDIA_ASSET_SCAN_STATE_INVALID' });
    }
    if (upload.intent.status === 'UPLOADED' && upload.asset.storage_object_version === null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_PINNED_VERSION_MISSING' });
    }
  }

  private assertPaymentExceptionReturnProofCompletable(
    upload: LockedUpload,
    attemptId?: string,
  ): void {
    if (
      !attemptId ||
      upload.asset.purpose !== 'REFUND_PROOF' ||
      upload.asset.visibility !== 'RESTRICTED' ||
      upload.intent.payment_exception_return_payout_attempt_id !== attemptId
    ) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.intent.is_expired) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_EXPIRED' });
    }
    if (upload.intent.status !== 'AUTHORIZED' && upload.intent.status !== 'UPLOADED') {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_NOT_COMPLETABLE' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.storage_object_version !== null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_OBJECT_VERSION_ALREADY_PINNED' });
    }
    if (
      upload.asset.storage_delete_reserved_at !== null ||
      upload.asset.storage_delete_started_at !== null ||
      upload.asset.storage_deleted_at !== null
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_STORAGE_DELETION_RESERVED' });
    }
    const sizeBytes = Number(upload.asset.size_bytes);
    if (
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > 10 * 1024 * 1024 ||
      !['image/jpeg', 'image/png'].includes(upload.asset.mime_type) ||
      !/^[a-f0-9]{64}$/i.test(upload.asset.checksum)
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_METADATA_INVALID' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.scan_status !== 'PENDING_SCAN') {
      throw new ConflictException({ code: 'MEDIA_ASSET_SCAN_STATE_INVALID' });
    }
    if (upload.intent.status === 'UPLOADED' && upload.asset.storage_object_version === null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_PINNED_VERSION_MISSING' });
    }
  }

  private assertCompletable(
    upload: LockedUpload,
    expectedPurpose: 'CMS_CONTENT' | 'CATALOG_CONTENT',
    actor: string,
  ): void {
    if (
      upload.asset.purpose !== expectedPurpose ||
      upload.intent.created_by_user_id !== actor ||
      !['PUBLIC', 'PRIVATE'].includes(upload.asset.visibility)
    ) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_DOMAIN_MISMATCH' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.intent.is_expired) {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_EXPIRED' });
    }
    if (upload.intent.status !== 'AUTHORIZED' && upload.intent.status !== 'UPLOADED') {
      throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_NOT_COMPLETABLE' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.storage_object_version !== null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_OBJECT_VERSION_ALREADY_PINNED' });
    }
    if (
      upload.asset.storage_delete_reserved_at !== null ||
      upload.asset.storage_delete_started_at !== null ||
      upload.asset.storage_deleted_at !== null
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_STORAGE_DELETION_RESERVED' });
    }
    const sizeBytes = Number(upload.asset.size_bytes);
    if (
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 1 ||
      sizeBytes > 10 * 1024 * 1024 ||
      !['image/jpeg', 'image/png'].includes(upload.asset.mime_type) ||
      !/^[a-f0-9]{64}$/i.test(upload.asset.checksum)
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_METADATA_INVALID' });
    }
    if (upload.intent.status === 'AUTHORIZED' && upload.asset.scan_status !== 'PENDING_SCAN') {
      throw new ConflictException({ code: 'MEDIA_ASSET_SCAN_STATE_INVALID' });
    }
    if (upload.intent.status === 'UPLOADED' && upload.asset.storage_object_version === null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_PINNED_VERSION_MISSING' });
    }
  }
}
