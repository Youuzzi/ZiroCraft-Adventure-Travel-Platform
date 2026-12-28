import {
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaDeliveryDatabase } from './media-delivery.database.js';

type MediaPurpose = 'CMS_CONTENT' | 'CATALOG_CONTENT';
interface MediaAssetApprovalRow {
  id: string;
  purpose: string;
  visibility: string;
  scan_status: string;
  public_delivery_blocked_at: Date | null;
  storage_object_version: string | null;
  storage_delete_reserved_at: Date | null;
  storage_delete_started_at: Date | null;
  storage_deleted_at: Date | null;
  updated_at: Date;
}
interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
  is_expired: boolean;
}

function requireFreshTotp(user: AuthenticatedUser, permission: string): void {
  if (!user.permissions.includes(permission))
    throw new ForbiddenException({ code: 'MEDIA_PERMISSION_REQUIRED' });
  const verifiedAt = user.mfaVerifiedAt ? Date.parse(user.mfaVerifiedAt) : Number.NaN;
  const age = Date.now() - verifiedAt;
  if (
    !user.mfaEnabled ||
    user.mfaMethod !== 'TOTP' ||
    !Number.isFinite(verifiedAt) ||
    age < 0 ||
    age > 300_000
  ) {
    throw new ForbiddenException({ code: 'MFA_STEP_UP_REQUIRED' });
  }
}

@Injectable()
export class MediaVisibilityService implements OnModuleDestroy {
  constructor(
    private readonly database: MediaDeliveryDatabase,
    private readonly audit: AuditService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.database.disconnect();
  }

  async makeCmsMediaPublic(
    mediaAssetId: string,
    user: AuthenticatedUser,
    input: { reason: string; expectedUpdatedAt: string; idempotencyKey: string },
    context: AuditRequestContext,
  ) {
    return this.makeMediaPublic(
      'CMS_CONTENT',
      'cms.media.manage',
      mediaAssetId,
      user,
      input,
      context,
    );
  }

  async makeCatalogMediaPublic(
    mediaAssetId: string,
    user: AuthenticatedUser,
    input: { reason: string; expectedUpdatedAt: string; idempotencyKey: string },
    context: AuditRequestContext,
  ) {
    return this.makeMediaPublic(
      'CATALOG_CONTENT',
      'catalog.product.media.manage',
      mediaAssetId,
      user,
      input,
      context,
    );
  }

  private async makeMediaPublic(
    purpose: MediaPurpose,
    permission: string,
    mediaAssetId: string,
    user: AuthenticatedUser,
    input: { reason: string; expectedUpdatedAt: string; idempotencyKey: string },
    context: AuditRequestContext,
  ): Promise<{
    mediaAssetId: string;
    visibility: 'PUBLIC';
    updatedAt: string;
    replayed: boolean;
    alreadyPublic: boolean;
  }> {
    requireFreshTotp(user, permission);
    const reason = input.reason?.trim() ?? '';
    const idempotencyKey = input.idempotencyKey?.trim() ?? '';
    const expectedUpdatedAt = new Date(input.expectedUpdatedAt);
    if (
      reason.length < 10 ||
      reason.length > 500 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(reason)
    ) {
      throw new ConflictException({ code: 'MEDIA_APPROVAL_REASON_INVALID' });
    }
    if (
      !idempotencyKey ||
      idempotencyKey.length > 200 ||
      /[\u0000-\u001f\u007f]/.test(idempotencyKey)
    ) {
      throw new ConflictException({ code: 'INVALID_IDEMPOTENCY_KEY' });
    }
    if (!Number.isFinite(expectedUpdatedAt.getTime())) {
      throw new ConflictException({ code: 'MEDIA_EXPECTED_UPDATED_AT_INVALID' });
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        mediaAssetId,
      )
    ) {
      throw new ConflictException({ code: 'MEDIA_ASSET_ID_INVALID' });
    }

    const databaseUrl = process.env.MEDIA_DELIVERY_DATABASE_URL?.trim();
    if (!databaseUrl)
      throw new ServiceUnavailableException({ code: 'MEDIA_DELIVERY_DATABASE_NOT_CONFIGURED' });
    await this.database.connect(databaseUrl);

    const scope = 'media.make-public:' + purpose + ':' + user.userId;
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          actor: user.userId,
          purpose,
          mediaAssetId,
          reason,
          expectedUpdatedAt: expectedUpdatedAt.toISOString(),
        }),
      )
      .digest('hex');

    return this.database.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + idempotencyKey}, 0))) AS lock_acquired`;
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, expires_at)
        VALUES (${scope}, ${idempotencyKey}, ${requestHash}, ${mediaAssetId}::uuid, clock_timestamp() + INTERVAL '24 hours')
        ON CONFLICT (scope, idempotency_key) DO NOTHING
        RETURNING id
      `;
      if (!inserted[0]) {
        const existingRows = await tx.$queryRaw<IdempotencyRow[]>`
          SELECT request_hash, response_reference, expires_at <= clock_timestamp() AS is_expired
          FROM idempotency_records WHERE scope = ${scope} AND idempotency_key = ${idempotencyKey}
        `;
        const existing = existingRows[0];
        if (!existing || existing.is_expired)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (existing.request_hash !== requestHash || existing.response_reference !== mediaAssetId) {
          throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        }
        const currentRows = await tx.$queryRaw<MediaAssetApprovalRow[]>`
          SELECT id, purpose, visibility, scan_status, public_delivery_blocked_at,
                 storage_object_version, storage_delete_reserved_at, storage_delete_started_at,
                 storage_deleted_at, updated_at
          FROM media_assets WHERE id = ${mediaAssetId}::uuid
        `;
        const current = currentRows[0];
        if (
          !current ||
          current.purpose !== purpose ||
          current.visibility !== 'PUBLIC' ||
          current.scan_status !== 'CLEAN' ||
          current.public_delivery_blocked_at !== null ||
          current.storage_delete_reserved_at !== null ||
          current.storage_delete_started_at !== null ||
          current.storage_deleted_at !== null
        ) {
          throw new ConflictException({ code: 'MEDIA_IDEMPOTENT_RESULT_UNAVAILABLE' });
        }
        return {
          mediaAssetId: current.id,
          visibility: 'PUBLIC' as const,
          updatedAt: current.updated_at.toISOString(),
          replayed: true,
          alreadyPublic: false,
        };
      }

      const assets = await tx.$queryRaw<MediaAssetApprovalRow[]>`
        SELECT id, purpose, visibility, scan_status, public_delivery_blocked_at,
               storage_object_version, storage_delete_reserved_at, storage_delete_started_at,
               storage_deleted_at, updated_at
        FROM media_assets WHERE id = ${mediaAssetId}::uuid FOR UPDATE
      `;
      const asset = assets[0];
      if (!asset || asset.purpose !== purpose)
        throw new ConflictException({ code: 'MEDIA_ASSET_NOT_FOUND' });
      if (asset.updated_at.getTime() !== expectedUpdatedAt.getTime()) {
        throw new ConflictException({ code: 'MEDIA_ASSET_VERSION_CONFLICT' });
      }
      if (asset.scan_status !== 'CLEAN' || !asset.storage_object_version) {
        throw new ConflictException({ code: 'MEDIA_ASSET_NOT_CLEAN' });
      }
      const safeVariants = await tx.$queryRaw<Array<{ ready_count: number }>>`
        SELECT COUNT(DISTINCT profile)::int AS ready_count
        FROM media_asset_variants
        WHERE media_asset_id = ${mediaAssetId}::uuid
          AND profile IN ('PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY')
          AND source_object_version = ${asset.storage_object_version}
          AND source_checksum = (
            SELECT checksum FROM media_assets WHERE id = ${mediaAssetId}::uuid
          )
      `;
      if (safeVariants[0]?.ready_count !== 2) {
        throw new ConflictException({ code: 'MEDIA_SAFE_VARIANTS_NOT_READY' });
      }
      if (
        asset.storage_delete_reserved_at ||
        asset.storage_delete_started_at ||
        asset.storage_deleted_at
      ) {
        throw new ConflictException({ code: 'MEDIA_ASSET_DELETION_RESERVED' });
      }

      const associations =
        purpose === 'CMS_CONTENT'
          ? await tx.$queryRaw<Array<{ has_owner: boolean }>>`
            SELECT (
              EXISTS (SELECT 1 FROM page_revision_media WHERE media_asset_id = ${mediaAssetId}::uuid)
              OR EXISTS (SELECT 1 FROM site_configuration_revision_media WHERE media_asset_id = ${mediaAssetId}::uuid)
              OR EXISTS (SELECT 1 FROM gallery_items WHERE media_asset_id = ${mediaAssetId}::uuid)
              OR EXISTS (SELECT 1 FROM team_member_profile_revision_media WHERE media_asset_id = ${mediaAssetId}::uuid)
            ) AS has_owner
          `
          : await tx.$queryRaw<Array<{ has_owner: boolean }>>`
            SELECT (
              EXISTS (SELECT 1 FROM travel_product_revision_media WHERE media_asset_id = ${mediaAssetId}::uuid)
              OR EXISTS (SELECT 1 FROM product_media WHERE media_asset_id = ${mediaAssetId}::uuid)
              OR EXISTS (SELECT 1 FROM destination_media WHERE media_asset_id = ${mediaAssetId}::uuid AND media_purpose = 'CATALOG_CONTENT')
            ) AS has_owner
          `;
      if (!associations[0]?.has_owner)
        throw new ConflictException({ code: 'MEDIA_OWNER_ASSOCIATION_REQUIRED' });

      if (asset.visibility === 'PUBLIC' && asset.public_delivery_blocked_at === null) {
        return {
          mediaAssetId,
          visibility: 'PUBLIC' as const,
          updatedAt: asset.updated_at.toISOString(),
          replayed: false,
          alreadyPublic: true,
        };
      }

      const updated = await tx.$queryRaw<Array<{ updated_at: Date }>>`
        UPDATE media_assets
        SET visibility = 'PUBLIC', public_delivery_blocked_at = NULL
        WHERE id = ${mediaAssetId}::uuid
          AND purpose = ${purpose}
          AND scan_status = 'CLEAN'
          AND storage_delete_reserved_at IS NULL
          AND storage_delete_started_at IS NULL
          AND storage_deleted_at IS NULL
        RETURNING updated_at
      `;
      if (!updated[0]) throw new ConflictException({ code: 'MEDIA_ASSET_APPROVAL_CONFLICT' });

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: user.userId,
        action: 'MEDIA_ASSET_PUBLIC_DELIVERY_APPROVED',
        entityType: 'MEDIA_ASSET',
        entityId: mediaAssetId,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason,
        metadata: { purpose, visibility: 'PUBLIC', scannerState: 'CLEAN' },
      });
      await tx.$executeRaw`
        INSERT INTO outbox_messages (
          deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
        ) VALUES (
          ${'media.asset.public_delivery_approved:' + mediaAssetId + ':' + requestHash},
          'media.asset.public_delivery_approved.v1', 1, 'MEDIA_ASSET', ${mediaAssetId}::uuid,
          jsonb_build_object('mediaAssetId', ${mediaAssetId}::text), 'PENDING'
        )
        ON CONFLICT (deduplication_key) DO NOTHING
      `;
      return {
        mediaAssetId,
        visibility: 'PUBLIC' as const,
        updatedAt: updated[0].updated_at.toISOString(),
        replayed: false,
        alreadyPublic: false,
      };
    });
  }
}
