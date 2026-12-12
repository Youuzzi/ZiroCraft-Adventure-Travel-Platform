import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaStorageGateway } from './media-storage.gateway.js';

type Executor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;

interface UploadIntentRow { id: string; status: string; expires_at: Date; is_expired: boolean; }
interface MediaAssetRow {
  id: string; storage_key: string; original_filename: string; mime_type: string;
  size_bytes: bigint; checksum: string; purpose: string; visibility: string;
  scan_status: string; storage_object_version: string | null;
  storage_delete_reserved_at: Date | null; storage_delete_started_at: Date | null; storage_deleted_at: Date | null;
}
interface LockedUpload { intent: UploadIntentRow; asset: MediaAssetRow; }

@Injectable()
export class MediaRuntimeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: MediaStorageGateway,
  ) {}

  /**
   * Domain services call this only after authorizing the resource and purpose.
   * No generic upload route or client-controlled purpose is exposed.
   */
  async completeCmsCatalogUpload(
    mediaAssetId: string,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ mediaAssetId: string; uploadStatus: 'UPLOADED'; scanStatus: string; replayed: boolean }> {
    const initial = await this.prisma.$transaction(tx => this.loadLockedUpload(tx, mediaAssetId));
    this.assertCompletable(initial);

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

    return this.prisma.$transaction(async tx => {
      const current = await this.loadLockedUpload(tx, mediaAssetId);
      this.assertCompletable(current);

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
        mediaAssetId, verified.objectVersion,
      );
      if (pinned !== 1) throw new ConflictException({ code: 'MEDIA_ASSET_NOT_AVAILABLE_FOR_UPLOAD' });

      const completed = await tx.$executeRawUnsafe(
        `UPDATE media_asset_upload_intents
         SET status = 'UPLOADED', uploaded_at = clock_timestamp(), updated_at = clock_timestamp()
         WHERE id = $1::uuid AND status = 'AUTHORIZED'`,
        current.intent.id,
      );
      if (completed !== 1) throw new ConflictException({ code: 'MEDIA_UPLOAD_INTENT_NOT_COMPLETABLE' });
      const deduplicationKey = 'media.asset.scan_requested:' + mediaAssetId + ':' + verified.objectVersion;
      await tx.$executeRawUnsafe(
        `INSERT INTO outbox_messages (
           deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
         ) VALUES (
           $1, 'media.asset.scan_requested.v1', 1, 'MEDIA_ASSET', $2::uuid,
           jsonb_build_object('mediaAssetId', $2::text), 'PENDING'
         )
         ON CONFLICT (deduplication_key) DO NOTHING`,
        deduplicationKey, mediaAssetId,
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
      `SELECT id, status, expires_at, expires_at <= clock_timestamp() AS is_expired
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

  private assertCompletable(upload: LockedUpload): void {
    if (!['CMS_CONTENT', 'CATALOG_CONTENT'].includes(upload.asset.purpose)
      || !['PUBLIC', 'PRIVATE'].includes(upload.asset.visibility)) {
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
    if (upload.asset.storage_delete_reserved_at !== null
      || upload.asset.storage_delete_started_at !== null
      || upload.asset.storage_deleted_at !== null) {
      throw new ConflictException({ code: 'MEDIA_ASSET_STORAGE_DELETION_RESERVED' });
    }
    const sizeBytes = Number(upload.asset.size_bytes);
    if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > 10 * 1024 * 1024
      || !['image/jpeg', 'image/png'].includes(upload.asset.mime_type)
      || !/^[a-f0-9]{64}$/i.test(upload.asset.checksum)) {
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
