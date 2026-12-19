import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { MediaDeliveryService } from '../media/media-delivery.service.js';
import { MediaStorageGateway } from '../media/media-storage.gateway.js';
import type { CreateTeamMemberProfileDto } from './dto/create-team-member-profile.dto.js';
import type { TeamMemberContentDto } from './dto/team-member-content.dto.js';
import type { TeamMemberMediaAssociationDto } from './dto/team-member-media-association.dto.js';
import type { UpdateTeamMemberProfileDraftDto } from './dto/update-team-member-profile-draft.dto.js';

type TransactionExecutor = Pick<PrismaService, '$queryRaw' | '$queryRawUnsafe' | '$executeRaw'>;
type CategoryCode = 'GUIDE' | 'ASSISTANT' | 'PORTER' | 'DOCUMENTER' | 'ADMIN';
type ProfileStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
type ContentSnapshot = {
  displayName: string;
  roleLabel: string | null;
  biography: string | null;
  experienceLabel: string | null;
  experienceStartYear: number | null;
  tripCount: number | null;
  ratingValue: number | null;
  reviewCount: number | null;
  specialties: string[];
  credentials: Array<{ name: string; issuer: string | null; year: number | null; displayNote: string | null }>;
};
type ProfileRow = {
  id: string; slug: string; category_code: CategoryCode; status: ProfileStatus; sort_order: number;
  current_draft_revision_id: string | null; published_revision_id: string | null;
  version: number; created_at: Date; updated_at: Date;
};
type RevisionRow = {
  id: string; team_member_profile_id: string; revision_number: number;
  content_snapshot: ContentSnapshot; status: string; published_at: Date | null;
};
type MediaAssociationRow = {
  media_asset_id: string; usage_role: 'PORTRAIT' | 'GALLERY_IMAGE'; sort_order: number;
  alt_text: string | null; caption: string | null;
};
type MediaAssetLockRow = {
  id: string; purpose: string; scan_status: string; visibility: string;
  storage_object_version: string | null; storage_delete_reserved_at: Date | null;
  storage_delete_started_at: Date | null; storage_deleted_at: Date | null;
};

@Injectable()
export class TeamMemberProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mediaDelivery: MediaDeliveryService,
    private readonly storageGateway: MediaStorageGateway,
  ) {}

  async listAdmin(query: { page?: string | undefined; pageSize?: string | undefined; category?: string | undefined; status?: string | undefined; search?: string | undefined }) {
    const page = this.parseInteger(query.page, 1, 1, 100_000, 'TEAM_MEMBER_PAGE_INVALID');
    const pageSize = this.parseInteger(query.pageSize, 50, 1, 100, 'TEAM_MEMBER_PAGE_SIZE_INVALID');
    const values: unknown[] = [];
    const filters: string[] = [];
    if (query.category) {
      const category = query.category.trim().toUpperCase();
      if (!this.isCategory(category)) throw new BadRequestException({ code: 'TEAM_MEMBER_CATEGORY_INVALID' });
      values.push(category);
      filters.push(`profile.category_code = $${values.length}`);
    }
    if (query.status) {
      const status = query.status.trim().toUpperCase();
      if (!['ACTIVE', 'INACTIVE', 'ARCHIVED'].includes(status)) {
        throw new BadRequestException({ code: 'TEAM_MEMBER_STATUS_FILTER_INVALID' });
      }
      values.push(status);
      filters.push(`profile.status = $${values.length}`);
    }
    if (query.search) {
      const search = query.search.trim();
      if (search.length > 120) throw new BadRequestException({ code: 'TEAM_MEMBER_SEARCH_INVALID' });
      values.push(`%${search}%`);
      filters.push(`(profile.slug ILIKE $${values.length} OR draft.content_snapshot->>'displayName' ILIKE $${values.length} OR published.content_snapshot->>'displayName' ILIKE $${values.length})`);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const totals = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `SELECT COUNT(*)::bigint AS total
       FROM team_member_profiles profile
       LEFT JOIN team_member_profile_revisions draft ON draft.id = profile.current_draft_revision_id
       LEFT JOIN team_member_profile_revisions published ON published.id = profile.published_revision_id
       ${where}`, ...values,
    );
    const total = Number(totals[0]?.total ?? 0n);
    const rows = await this.prisma.$queryRawUnsafe<Array<ProfileRow & {
      draft_content: ContentSnapshot | null; published_content: ContentSnapshot | null;
    }>>(
      `SELECT profile.id, profile.slug, profile.category_code, profile.status, profile.sort_order,
              profile.current_draft_revision_id, profile.published_revision_id, profile.version,
              profile.created_at, profile.updated_at,
              draft.content_snapshot AS draft_content, published.content_snapshot AS published_content
       FROM team_member_profiles profile
       LEFT JOIN team_member_profile_revisions draft ON draft.id = profile.current_draft_revision_id
       LEFT JOIN team_member_profile_revisions published ON published.id = profile.published_revision_id
       ${where}
       ORDER BY profile.sort_order, profile.created_at DESC, profile.id
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      ...values, pageSize, (page - 1) * pageSize,
    );
    return {
      page, pageSize, total,
      items: rows.map(row => ({
        teamMemberProfileId: row.id, slug: row.slug, categoryCode: row.category_code,
        status: row.status, sortOrder: row.sort_order, version: row.version,
        currentDraftRevisionId: row.current_draft_revision_id,
        publishedRevisionId: row.published_revision_id,
        draft: row.draft_content, published: row.published_content,
        createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(),
      })),
    };
  }

  async getAdmin(profileId: string) {
    const rows = await this.prisma.$queryRaw<Array<ProfileRow>>`
      SELECT * FROM team_member_profiles WHERE id = ${profileId}::uuid
    `;
    const profile = rows[0];
    if (!profile) throw new NotFoundException({ code: 'TEAM_MEMBER_PROFILE_NOT_FOUND' });
    const revisions = await this.prisma.$queryRaw<Array<RevisionRow>>`
      SELECT * FROM team_member_profile_revisions
      WHERE team_member_profile_id = ${profileId}::uuid
      ORDER BY revision_number DESC
    `;
    const associations = revisions.length
      ? await this.prisma.$queryRawUnsafe<Array<MediaAssociationRow & { team_member_profile_revision_id: string }>>(
        `SELECT team_member_profile_revision_id, media_asset_id, usage_role, sort_order, alt_text, caption
         FROM team_member_profile_revision_media
         WHERE team_member_profile_revision_id = ANY($1::uuid[])
         ORDER BY team_member_profile_revision_id, usage_role, sort_order, media_asset_id`,
        revisions.map(revision => revision.id),
      )
      : [];
    const mediaByRevision = new Map<string, MediaAssociationRow[]>();
    for (const association of associations) {
      const current = mediaByRevision.get(association.team_member_profile_revision_id) ?? [];
      current.push({
        media_asset_id: association.media_asset_id, usage_role: association.usage_role,
        sort_order: association.sort_order, alt_text: association.alt_text, caption: association.caption,
      });
      mediaByRevision.set(association.team_member_profile_revision_id, current);
    }
    return {
      teamMemberProfileId: profile.id, slug: profile.slug, categoryCode: profile.category_code,
      status: profile.status, sortOrder: profile.sort_order, version: profile.version,
      currentDraftRevisionId: profile.current_draft_revision_id,
      publishedRevisionId: profile.published_revision_id,
      revisions: revisions.map(revision => ({
        revisionId: revision.id, revisionNumber: revision.revision_number,
        status: revision.status, content: revision.content_snapshot,
        mediaAssociations: (mediaByRevision.get(revision.id) ?? []).map(item => ({
          mediaAssetId: item.media_asset_id, usageRole: item.usage_role, sortOrder: item.sort_order,
          altText: item.alt_text, caption: item.caption,
        })),
        publishedAt: revision.published_at?.toISOString() ?? null,
      })),
    };
  }

  async preview(profileId: string, revisionId: string) {
    const revisions = await this.prisma.$queryRaw<Array<RevisionRow & { slug: string; status_owner: string }>>`
      SELECT revision.*, profile.slug, profile.status AS status_owner
      FROM team_member_profile_revisions revision
      INNER JOIN team_member_profiles profile ON profile.id = revision.team_member_profile_id
      WHERE profile.id = ${profileId}::uuid AND revision.id = ${revisionId}::uuid
    `;
    const revision = revisions[0];
    if (!revision) throw new NotFoundException({ code: 'TEAM_MEMBER_REVISION_NOT_FOUND' });
    if (revision.status !== 'DRAFT' || revision.status_owner === 'ARCHIVED') {
      throw new ConflictException({ code: 'TEAM_MEMBER_PREVIEW_REQUIRES_ACTIVE_DRAFT' });
    }
    const associations = await this.prisma.$queryRaw<Array<MediaAssociationRow & {
      safe_thumbnail_ready: boolean; safe_display_ready: boolean;
    }>>`
      SELECT association.media_asset_id, association.usage_role, association.sort_order,
             association.alt_text, association.caption,
             EXISTS (
               SELECT 1 FROM media_asset_variants variant
               WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_THUMBNAIL'
                 AND variant.source_object_version = asset.storage_object_version
                 AND variant.source_checksum = asset.checksum
             ) AS safe_thumbnail_ready,
             EXISTS (
               SELECT 1 FROM media_asset_variants variant
               WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_DISPLAY'
                 AND variant.source_object_version = asset.storage_object_version
                 AND variant.source_checksum = asset.checksum
             ) AS safe_display_ready
      FROM team_member_profile_revision_media association
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      WHERE association.team_member_profile_revision_id = ${revisionId}::uuid
        AND asset.purpose = 'CMS_CONTENT' AND asset.scan_status = 'CLEAN'
        AND asset.storage_object_version IS NOT NULL
        AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND asset.visibility IN ('PRIVATE', 'PUBLIC')
      ORDER BY association.usage_role, association.sort_order, association.media_asset_id
    `;
    const media = associations.map(association => ({
      mediaAssetId: association.media_asset_id, usageRole: association.usage_role,
      sortOrder: association.sort_order, altText: association.alt_text,
      caption: association.caption,
      safeVariantReady: association.safe_thumbnail_ready && association.safe_display_ready,
    }));
    return {
      teamMemberProfileId: profileId, revisionId, slug: revision.slug,
      content: revision.content_snapshot, media,
      previewOnly: true,
    };
  }

  async streamPreviewMedia(profileId: string, revisionId: string, mediaAssetId: string) {
    const rows = await this.prisma.$queryRaw<Array<{ storage_key: string; object_version: string }>>`
      SELECT variant.storage_key, variant.storage_object_version AS object_version
      FROM team_member_profiles profile
      INNER JOIN team_member_profile_revisions revision
        ON revision.team_member_profile_id = profile.id
      INNER JOIN team_member_profile_revision_media association
        ON association.team_member_profile_revision_id = revision.id
        AND association.team_member_profile_id = profile.id
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
        AND variant.profile = 'PUBLIC_DISPLAY'
        AND variant.source_object_version = asset.storage_object_version
        AND variant.source_checksum = asset.checksum
      WHERE profile.id = ${profileId}::uuid
        AND revision.id = ${revisionId}::uuid AND revision.status = 'DRAFT'
        AND profile.current_draft_revision_id = revision.id AND profile.status <> 'ARCHIVED'
        AND association.media_asset_id = ${mediaAssetId}::uuid
        AND asset.purpose = 'CMS_CONTENT' AND asset.scan_status = 'CLEAN'
        AND asset.storage_object_version IS NOT NULL AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND variant.mime_type IN ('image/jpeg', 'image/png')
      LIMIT 1
    `;
    const variant = rows[0];
    if (!variant) throw new NotFoundException({ code: 'TEAM_MEMBER_PREVIEW_MEDIA_NOT_AVAILABLE' });
    return this.storageGateway.streamVersionedObject({
      storageKey: variant.storage_key, objectVersion: variant.object_version,
      maxSizeBytes: 10 * 1024 * 1024,
    });
  }

  async create(
    input: CreateTeamMemberProfileDto, actor: string, idempotencyKey: string, ctx: AuditRequestContext,
  ) {
    this.validateSlug(input.slug);
    if (!this.isCategory(input.categoryCode)) throw new BadRequestException({ code: 'TEAM_MEMBER_CATEGORY_INVALID' });
    const content = this.toSnapshot(input.contentSnapshot);
    this.assertIdempotencyKey(idempotencyKey);
    const scope = `cms.team_member.create:${actor}`;
    const requestHash = this.hash({ slug: input.slug, categoryCode: input.categoryCode, content });
    const profileId = randomUUID();
    const revisionId = randomUUID();

    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw<Array<{ locked: number }>>`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + idempotencyKey}, 0))) AS lock_acquired`;
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, expires_at)
        VALUES (${scope}, ${idempotencyKey}, ${requestHash}, ${profileId}::uuid, clock_timestamp() + INTERVAL '24 hours')
        ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id
      `;
      if (!inserted[0]) {
        const existing = await tx.$queryRaw<Array<{ request_hash: string; response_snapshot: unknown | null; expired: boolean }>>`
          SELECT request_hash, response_snapshot, expires_at <= clock_timestamp() AS expired
          FROM idempotency_records WHERE scope = ${scope} AND idempotency_key = ${idempotencyKey}
        `;
        if (!existing[0] || existing[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (existing[0].request_hash !== requestHash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        if (existing[0].response_snapshot === null) throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
        const snapshot=existing[0].response_snapshot as {
          teamMemberProfileId: string; revisionId: string; slug: string; status: string; version: number; replayed: boolean;
        };
        return {...snapshot,replayed:true};
      }

      await tx.$queryRaw<Array<{ locked: number }>>`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended('cms.team_member.directory_order', 0))) AS lock_acquired`;
      const nextOrder = await tx.$queryRaw<Array<{ sort_order: number }>>`
        SELECT COALESCE(MAX(sort_order), -1) + 1 AS sort_order
        FROM team_member_profiles WHERE status <> 'ARCHIVED'
      `;
      const createdProfile = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO team_member_profiles (id, slug, category_code, sort_order)
        VALUES (${profileId}::uuid, ${input.slug}, ${input.categoryCode}, ${nextOrder[0]?.sort_order ?? 0})
        ON CONFLICT (slug) DO NOTHING RETURNING id
      `;
      if (!createdProfile[0]) throw new ConflictException({ code: 'TEAM_MEMBER_SLUG_ALREADY_EXISTS' });
      await tx.$executeRaw`
        INSERT INTO team_member_profile_revisions (
          id, team_member_profile_id, revision_number, content_snapshot, status, edited_by_user_id
        ) VALUES (${revisionId}::uuid, ${profileId}::uuid, 1, ${JSON.stringify(content)}::jsonb, 'DRAFT', ${actor}::uuid)
      `;
      await tx.$executeRaw`
        UPDATE team_member_profiles SET current_draft_revision_id = ${revisionId}::uuid, version = version + 1
        WHERE id = ${profileId}::uuid
      `;
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CMS_TEAM_MEMBER_CREATED',
        entityType: 'TEAM_MEMBER_PROFILE', entityId: profileId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { slug: input.slug, categoryCode: input.categoryCode, revisionId },
      });
      const result={
        teamMemberProfileId: profileId, revisionId, slug: input.slug,
        status: 'INACTIVE', version: 2, replayed: false,
      };
      const snapshot=JSON.parse(JSON.stringify(result)) as typeof result;
      const stored=await tx.$executeRaw`UPDATE idempotency_records SET response_snapshot=${JSON.stringify(snapshot)}::jsonb WHERE scope=${scope} AND idempotency_key=${idempotencyKey} AND response_snapshot IS NULL`;
      if(stored!==1) throw new ConflictException({code:'IDEMPOTENCY_RESULT_UNAVAILABLE'});
      return snapshot;
    });
  }

  async updateDraft(
    profileId: string, input: UpdateTeamMemberProfileDraftDto, actor: string, ctx: AuditRequestContext,
  ) {
    if (input.expectedRevisionId === undefined) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_EXPECTED_REVISION_REQUIRED' });
    }
    const content = this.toSnapshot(input.contentSnapshot);
    const associations = this.normalizeAssociations(input.mediaAssociations);
    return this.prisma.$transaction(async tx => {
      const profiles = await tx.$queryRaw<ProfileRow[]>`
        SELECT * FROM team_member_profiles WHERE id = ${profileId}::uuid FOR UPDATE
      `;
      const profile = profiles[0];
      if (!profile) throw new NotFoundException({ code: 'TEAM_MEMBER_PROFILE_NOT_FOUND' });
      if (profile.status === 'ARCHIVED') throw new ConflictException({ code: 'TEAM_MEMBER_PROFILE_ARCHIVED' });
      if (profile.current_draft_revision_id !== (input.expectedRevisionId ?? null)) {
        throw new ConflictException({ code: 'TEAM_MEMBER_DRAFT_REVISION_STALE' });
      }
      if (associations.length > 0) await this.lockMediaAssets(tx, associations.map(item => item.mediaAssetId));

      if (profile.current_draft_revision_id) {
        await tx.$executeRaw`
          UPDATE team_member_profile_revisions SET status = 'DISCARDED'
          WHERE id = ${profile.current_draft_revision_id}::uuid AND status = 'DRAFT'
        `;
      }
      const numbers = await tx.$queryRaw<Array<{ next_number: number }>>`
        SELECT COALESCE(MAX(revision_number), 0) + 1 AS next_number
        FROM team_member_profile_revisions WHERE team_member_profile_id = ${profileId}::uuid
      `;
      const revisionId = randomUUID();
      await tx.$executeRaw`
        INSERT INTO team_member_profile_revisions (
          id, team_member_profile_id, revision_number, content_snapshot, status, edited_by_user_id
        ) VALUES (
          ${revisionId}::uuid, ${profileId}::uuid, ${numbers[0]?.next_number ?? 1},
          ${JSON.stringify(content)}::jsonb, 'DRAFT', ${actor}::uuid
        )
      `;
      await tx.$executeRaw`
        UPDATE team_member_profiles SET current_draft_revision_id = ${revisionId}::uuid,
          version = version + 1 WHERE id = ${profileId}::uuid
      `;
      for (const association of associations) {
        await tx.$executeRaw`
          INSERT INTO team_member_profile_revision_media (
            team_member_profile_id, team_member_profile_revision_id, media_asset_id,
            usage_role, sort_order, alt_text, caption
          ) VALUES (
            ${profileId}::uuid, ${revisionId}::uuid, ${association.mediaAssetId}::uuid,
            ${association.usageRole}, ${association.sortOrder}, ${association.altText}, ${association.caption}
          )
        `;
      }
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CMS_TEAM_MEMBER_DRAFT_SAVED',
        entityType: 'TEAM_MEMBER_PROFILE', entityId: profileId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { revisionId, revisionNumber: numbers[0]?.next_number ?? 1, mediaCount: associations.length },
      });
      return { teamMemberProfileId: profileId, revisionId, revisionNumber: numbers[0]?.next_number ?? 1 };
    });
  }

  async publish(profileId: string, expectedRevisionId: string, actor: string, ctx: AuditRequestContext) {
    return this.prisma.$transaction(async tx => {
      const profiles = await tx.$queryRaw<ProfileRow[]>`
        SELECT * FROM team_member_profiles WHERE id = ${profileId}::uuid FOR UPDATE
      `;
      const profile = profiles[0];
      if (!profile) throw new NotFoundException({ code: 'TEAM_MEMBER_PROFILE_NOT_FOUND' });
      if (profile.status === 'ARCHIVED') throw new ConflictException({ code: 'TEAM_MEMBER_PROFILE_ARCHIVED' });

      if (!profile.current_draft_revision_id && profile.published_revision_id === expectedRevisionId && profile.status === 'ACTIVE') {
        return { teamMemberProfileId: profileId, revisionId: expectedRevisionId, status: 'ACTIVE', reactivated: false };
      }
      if (!profile.current_draft_revision_id && profile.published_revision_id === expectedRevisionId && profile.status === 'INACTIVE') {
        await this.lockPublishMedia(tx, profileId, expectedRevisionId);
        await tx.$executeRaw`
          UPDATE team_member_profiles SET status = 'ACTIVE', version = version + 1
          WHERE id = ${profileId}::uuid
        `;
        await this.enqueue(tx, 'cms.team_member.published.v1', profileId, profile.version + 1, {
          profileId, revisionId: expectedRevisionId, slug: profile.slug, reactivated: true,
        });
        await this.audit.record(tx, {
          actorType: 'HUMAN', actorUserId: actor, action: 'CMS_TEAM_MEMBER_REACTIVATED',
          entityType: 'TEAM_MEMBER_PROFILE', entityId: profileId, outcome: 'SUCCESS',
          requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
          metadata: { revisionId: expectedRevisionId },
        });
        return { teamMemberProfileId: profileId, revisionId: expectedRevisionId, status: 'ACTIVE', reactivated: true };
      }

      if (profile.current_draft_revision_id !== expectedRevisionId) {
        throw new ConflictException({ code: 'TEAM_MEMBER_DRAFT_REVISION_STALE' });
      }
      await this.lockPublishMedia(tx, profileId, expectedRevisionId);
      if (profile.published_revision_id) {
        await tx.$executeRaw`
          UPDATE team_member_profile_revisions SET status = 'SUPERSEDED'
          WHERE id = ${profile.published_revision_id}::uuid AND status = 'PUBLISHED'
        `;
      }
      await tx.$executeRaw`
        UPDATE team_member_profile_revisions SET status = 'PUBLISHED', published_at = clock_timestamp()
        WHERE id = ${expectedRevisionId}::uuid AND team_member_profile_id = ${profileId}::uuid AND status = 'DRAFT'
      `;
      await tx.$executeRaw`
        UPDATE team_member_profiles SET status = 'ACTIVE', published_revision_id = ${expectedRevisionId}::uuid,
          current_draft_revision_id = NULL, version = version + 1
        WHERE id = ${profileId}::uuid
      `;
      await this.enqueue(tx, 'cms.team_member.published.v1', profileId, profile.version + 1, {
        profileId, revisionId: expectedRevisionId, slug: profile.slug,
      });
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CMS_TEAM_MEMBER_PUBLISHED',
        entityType: 'TEAM_MEMBER_PROFILE', entityId: profileId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { revisionId: expectedRevisionId },
      });
      return { teamMemberProfileId: profileId, revisionId: expectedRevisionId, status: 'ACTIVE', reactivated: false };
    });
  }

  async unpublish(profileId: string, expectedPublishedRevisionId: string, actor: string, ctx: AuditRequestContext) {
    return this.prisma.$transaction(async tx => {
      const profiles = await tx.$queryRaw<ProfileRow[]>`
        SELECT * FROM team_member_profiles WHERE id = ${profileId}::uuid FOR UPDATE
      `;
      const profile = profiles[0];
      if (!profile) throw new NotFoundException({ code: 'TEAM_MEMBER_PROFILE_NOT_FOUND' });
      if (profile.status !== 'ACTIVE' || profile.published_revision_id !== expectedPublishedRevisionId) {
        throw new ConflictException({ code: 'TEAM_MEMBER_PUBLISHED_REVISION_STALE' });
      }
      await tx.$executeRaw`
        UPDATE team_member_profiles SET status = 'INACTIVE', version = version + 1
        WHERE id = ${profileId}::uuid
      `;
      await this.enqueue(tx, 'cms.team_member.unpublished.v1', profileId, profile.version + 1, {
        profileId, revisionId: expectedPublishedRevisionId, slug: profile.slug,
      });
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CMS_TEAM_MEMBER_UNPUBLISHED',
        entityType: 'TEAM_MEMBER_PROFILE', entityId: profileId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { revisionId: expectedPublishedRevisionId },
      });
      return { teamMemberProfileId: profileId, revisionId: expectedPublishedRevisionId, status: 'INACTIVE' };
    });
  }

  async archive(profileId: string, expectedVersion: number, reason: string, actor: string, ctx: AuditRequestContext) {
    const normalizedReason = reason?.trim() ?? '';
    if (normalizedReason.length < 10 || normalizedReason.length > 500) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_ARCHIVE_REASON_INVALID' });
    }
    return this.prisma.$transaction(async tx => {
      const profiles = await tx.$queryRaw<ProfileRow[]>`
        SELECT * FROM team_member_profiles WHERE id = ${profileId}::uuid FOR UPDATE
      `;
      const profile = profiles[0];
      if (!profile) throw new NotFoundException({ code: 'TEAM_MEMBER_PROFILE_NOT_FOUND' });
      if (profile.status === 'ARCHIVED') throw new ConflictException({ code: 'TEAM_MEMBER_PROFILE_ARCHIVED' });
      if (profile.version !== expectedVersion) throw new ConflictException({ code: 'TEAM_MEMBER_PROFILE_VERSION_STALE' });
      if (profile.current_draft_revision_id) {
        await tx.$executeRaw`
          UPDATE team_member_profile_revisions SET status = 'DISCARDED'
          WHERE id = ${profile.current_draft_revision_id}::uuid AND status = 'DRAFT'
        `;
      }
      await tx.$executeRaw`
        UPDATE team_member_profiles SET status = 'ARCHIVED', current_draft_revision_id = NULL,
          version = version + 1 WHERE id = ${profileId}::uuid
      `;
      await this.enqueue(tx, 'cms.team_member.archived.v1', profileId, profile.version + 1, {
        profileId, slug: profile.slug,
      });
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CMS_TEAM_MEMBER_ARCHIVED',
        entityType: 'TEAM_MEMBER_PROFILE', entityId: profileId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        reason: normalizedReason, metadata: { previousStatus: profile.status },
      });
      return { teamMemberProfileId: profileId, status: 'ARCHIVED', version: profile.version + 1 };
    });
  }

  async reorder(
    orderedProfileIds: string[], expectedVersions: Record<string, number>, actor: string,
    idempotencyKey: string, ctx: AuditRequestContext,
  ) {
    if (!Array.isArray(orderedProfileIds) || orderedProfileIds.length < 1 || orderedProfileIds.length > 200
      || new Set(orderedProfileIds).size !== orderedProfileIds.length) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_REORDER_LIST_INVALID' });
    }
    this.assertIdempotencyKey(idempotencyKey);
    const scope = `cms.team_member.reorder:${actor}`;
    const requestHash = this.hash({ orderedProfileIds, expectedVersions });
    const responseReference = orderedProfileIds[0]!;
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw<Array<{ locked: number }>>`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + idempotencyKey}, 0))) AS lock_acquired`;
      await tx.$queryRaw<Array<{ locked: number }>>`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended('cms.team_member.directory_order', 0))) AS lock_acquired`;
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO idempotency_records (scope, idempotency_key, request_hash, response_reference, expires_at)
        VALUES (${scope}, ${idempotencyKey}, ${requestHash}, ${responseReference}::uuid, clock_timestamp() + INTERVAL '24 hours')
        ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id
      `;
      if (!inserted[0]) {
        const existing = await tx.$queryRaw<Array<{ request_hash: string; expired: boolean }>>`
          SELECT request_hash, expires_at <= clock_timestamp() AS expired
          FROM idempotency_records WHERE scope = ${scope} AND idempotency_key = ${idempotencyKey}
        `;
        if (!existing[0] || existing[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (existing[0].request_hash !== requestHash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        return { orderedProfileIds };
      }
      const profiles = await tx.$queryRaw<ProfileRow[]>`
        SELECT * FROM team_member_profiles
        WHERE status <> 'ARCHIVED'
        ORDER BY id FOR UPDATE
      `;
      if (profiles.length !== orderedProfileIds.length
        || profiles.some(profile => !orderedProfileIds.includes(profile.id))) {
        throw new ConflictException({ code: 'TEAM_MEMBER_REORDER_SET_STALE' });
      }
      if (Object.keys(expectedVersions).length !== profiles.length) {
        throw new BadRequestException({ code: 'TEAM_MEMBER_REORDER_VERSIONS_INVALID' });
      }
      for (const profile of profiles) {
        if (profile.status === 'ARCHIVED') throw new ConflictException({ code: 'TEAM_MEMBER_REORDER_ARCHIVED_PROFILE' });
        if (expectedVersions[profile.id] !== profile.version) {
          throw new ConflictException({ code: 'TEAM_MEMBER_PROFILE_VERSION_STALE' });
        }
      }
      const byId = new Map(profiles.map(profile => [profile.id, profile]));
      for (let index = 0; index < orderedProfileIds.length; index += 1) {
        const profileId = orderedProfileIds[index]!;
        const profile = byId.get(profileId)!;
        await tx.$executeRaw`
          UPDATE team_member_profiles SET sort_order = ${index}, version = version + 1
          WHERE id = ${profileId}::uuid
        `;
        await this.enqueue(tx, 'cms.team_member.reordered.v1', profileId, profile.version + 1, {
          profileId, slug: profile.slug, sortOrder: index,
        });
      }
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'CMS_TEAM_MEMBER_REORDERED',
        entityType: 'TEAM_MEMBER_PROFILE', entityId: responseReference, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        metadata: { orderedProfileIds },
      });
      return { orderedProfileIds };
    });
  }

  async publicList(query: { page?: string | undefined; pageSize?: string | undefined; category?: string | undefined }) {
    const page = this.parseInteger(query.page, 1, 1, 100_000, 'TEAM_MEMBER_PAGE_INVALID');
    const pageSize = this.parseInteger(query.pageSize, 20, 1, 100, 'TEAM_MEMBER_PAGE_SIZE_INVALID');
    const values: unknown[] = [];
    let categoryFilter = '';
    if (query.category) {
      const category = query.category.trim().toUpperCase();
      if (!this.isCategory(category)) throw new BadRequestException({ code: 'TEAM_MEMBER_CATEGORY_INVALID' });
      values.push(category);
      categoryFilter = `AND profile.category_code = $${values.length}`;
    }
    const totals = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `SELECT COUNT(*)::bigint AS total FROM team_member_profiles profile
       INNER JOIN team_member_profile_revisions revision ON revision.id = profile.published_revision_id
       WHERE profile.status = 'ACTIVE' AND revision.status = 'PUBLISHED' ${categoryFilter}`, ...values,
    );
    const total = Number(totals[0]?.total ?? 0n);
    const rows = await this.prisma.$queryRawUnsafe<Array<{
      id: string; slug: string; category_code: CategoryCode; revision_id: string;
      content_snapshot: ContentSnapshot; portrait_media_asset_id: string | null;
    }>>(
      `SELECT profile.id, profile.slug, profile.category_code, revision.id AS revision_id,
              revision.content_snapshot, portrait.media_asset_id AS portrait_media_asset_id
       FROM team_member_profiles profile
       INNER JOIN team_member_profile_revisions revision ON revision.id = profile.published_revision_id
       LEFT JOIN LATERAL (
         SELECT media_asset_id FROM team_member_profile_revision_media
         WHERE team_member_profile_revision_id = revision.id AND usage_role = 'PORTRAIT'
         ORDER BY sort_order, media_asset_id LIMIT 1
       ) portrait ON TRUE
       WHERE profile.status = 'ACTIVE' AND revision.status = 'PUBLISHED' ${categoryFilter}
       ORDER BY profile.sort_order, profile.id
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      ...values, pageSize, (page - 1) * pageSize,
    );
    const items = await Promise.all(rows.map(async row => ({
      slug: row.slug, categoryCode: row.category_code,
      displayName: row.content_snapshot.displayName,
      roleLabel: row.content_snapshot.roleLabel,
      experienceLabel: row.content_snapshot.experienceLabel,
      experienceStartYear: row.content_snapshot.experienceStartYear,
      tripCount: row.content_snapshot.tripCount,
      ratingValue: row.content_snapshot.ratingValue,
      reviewCount: row.content_snapshot.reviewCount,
      specialties: row.content_snapshot.specialties,
      portrait: row.portrait_media_asset_id ? await this.resolvePublicTeamMemberMedia({
        teamMemberProfileRevisionId: row.revision_id, mediaAssetId: row.portrait_media_asset_id, usageRole: 'PORTRAIT',
      }) : null,
    })));
    return { page, pageSize, total, items };
  }

  async publicDetail(slug: string) {
    const rows = await this.prisma.$queryRaw<Array<{
      id: string; slug: string; category_code: CategoryCode; revision_id: string;
      content_snapshot: ContentSnapshot;
    }>>`
      SELECT profile.id, profile.slug, profile.category_code, revision.id AS revision_id, revision.content_snapshot
      FROM team_member_profiles profile
      INNER JOIN team_member_profile_revisions revision ON revision.id = profile.published_revision_id
      WHERE profile.slug = ${slug} AND profile.status = 'ACTIVE' AND revision.status = 'PUBLISHED'
    `;
    const profile = rows[0];
    if (!profile) throw new NotFoundException({ code: 'TEAM_MEMBER_PROFILE_NOT_FOUND' });
    const associations = await this.prisma.$queryRaw<Array<MediaAssociationRow>>`
      SELECT media_asset_id, usage_role, sort_order, alt_text, caption
      FROM team_member_profile_revision_media
      WHERE team_member_profile_revision_id = ${profile.revision_id}::uuid
      ORDER BY CASE usage_role WHEN 'PORTRAIT' THEN 0 ELSE 1 END, sort_order, media_asset_id
    `;
    const resolvedMedia = await Promise.all(associations.map(async association => {
      const media = await this.resolvePublicTeamMemberMedia({
        teamMemberProfileRevisionId: profile.revision_id,
        mediaAssetId: association.media_asset_id, usageRole: association.usage_role,
      });
      return media ? {
        usageRole: association.usage_role, sortOrder: association.sort_order,
        altText: association.alt_text, caption: association.caption, media,
      } : null;
    }));
    const media = resolvedMedia.filter((item): item is NonNullable<typeof item> => item !== null);
    const portrait = media.find((item) => item.usageRole === 'PORTRAIT')?.media ?? null;
    const gallery = media
      .filter((item) => item.usageRole === 'GALLERY_IMAGE')
      .map((item) => item.media);
    const credentials = profile.content_snapshot.credentials.map((item) =>
      [item.name, item.issuer, item.year, item.displayNote].filter(Boolean).join(' · '),
    );
    const whatsappNumber = await this.publishedWhatsappNumber();
    const cta = whatsappNumber ? {
      label: 'Konsultasi Private Trip',
      whatsappUrl: this.privateTripWhatsAppUrl(whatsappNumber, profile.content_snapshot.displayName),
    } : null;
    return {
      slug: profile.slug,
      categoryCode: profile.category_code,
      ...profile.content_snapshot,
      credentials,
      portrait,
      gallery,
      cta,
    };
  }

  private async resolvePublicTeamMemberMedia(input: {
    teamMemberProfileRevisionId: string; mediaAssetId: string; usageRole: string;
  }) {
    try {
      return await this.mediaDelivery.resolveTeamMemberProfileMedia(input);
    } catch (error) {
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }

  private async publishedWhatsappNumber(): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<Array<{ whatsapp_number: string | null }>>`
      SELECT revision.content_snapshot->'contact'->>'whatsappNumber' AS whatsapp_number
      FROM site_configurations configuration
      INNER JOIN site_configuration_revisions revision
        ON revision.id = configuration.published_revision_id
      WHERE configuration.code = 'PRIMARY'
        AND configuration.status IN ('PUBLISHED', 'ACTIVE')
        AND revision.publication_state = 'PUBLISHED'
      LIMIT 1
    `;
    const value = rows[0]?.whatsapp_number?.trim() ?? '';
    return /^\+[1-9][0-9]{7,14}$/.test(value) ? value : null;
  }

  private privateTripWhatsAppUrl(number: string, guideName: string): string {
    const digits = number.replace(/\D/g, '');
    const message = [
      'Halo NUN ADVENTURE, saya ingin konsultasi mengenai rencana Private Trip.',
      '',
      `Saya tertarik berkonsultasi dengan ${guideName}.`,
      'Tujuan/gunung:',
      'Tanggal rencana:',
      'Jumlah peserta:',
      'Durasi perjalanan:',
      '',
      'Mohon arahan dan informasi lebih lanjut. Terima kasih.',
    ].join('\n');
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  private async lockMediaAssets(
    tx: TransactionExecutor,
    mediaAssetIds: string[],
  ) {
    const ids = [...new Set(mediaAssetIds)].sort();
    if (ids.length !== mediaAssetIds.length) throw new BadRequestException({ code: 'TEAM_MEMBER_MEDIA_DUPLICATE' });
    const rows = await tx.$queryRawUnsafe<MediaAssetLockRow[]>(
      `SELECT id, purpose, scan_status, visibility, storage_object_version,
              storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at
       FROM media_assets WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`, ids,
    );
    if (rows.length !== ids.length) throw new NotFoundException({ code: 'TEAM_MEMBER_MEDIA_NOT_FOUND' });
    for (const asset of rows) {
      if (asset.purpose !== 'CMS_CONTENT' || asset.scan_status !== 'CLEAN'
        || !asset.storage_object_version || asset.storage_delete_reserved_at
        || asset.storage_delete_started_at || asset.storage_deleted_at
        || !['PRIVATE', 'PUBLIC'].includes(asset.visibility)) {
        throw new ConflictException({ code: 'TEAM_MEMBER_MEDIA_NOT_ELIGIBLE' });
      }
    }
  }

  private async lockPublishMedia(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    profileId: string, revisionId: string,
  ) {
    const rows = await tx.$queryRaw<Array<{
      id: string; purpose: string; scan_status: string; visibility: string;
      storage_object_version: string | null; public_delivery_blocked_at: Date | null;
      storage_delete_reserved_at: Date | null; storage_delete_started_at: Date | null; storage_deleted_at: Date | null;
      thumbnail_ready: boolean; display_ready: boolean;
    }>>`
      SELECT asset.id, asset.purpose, asset.scan_status, asset.visibility,
             asset.storage_object_version, asset.public_delivery_blocked_at,
             asset.storage_delete_reserved_at, asset.storage_delete_started_at, asset.storage_deleted_at,
             EXISTS (
               SELECT 1 FROM media_asset_variants variant
               WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_THUMBNAIL'
                 AND variant.source_object_version = asset.storage_object_version
                 AND variant.source_checksum = asset.checksum
             ) AS thumbnail_ready,
             EXISTS (
               SELECT 1 FROM media_asset_variants variant
               WHERE variant.media_asset_id = asset.id AND variant.profile = 'PUBLIC_DISPLAY'
                 AND variant.source_object_version = asset.storage_object_version
                 AND variant.source_checksum = asset.checksum
             ) AS display_ready
      FROM team_member_profile_revision_media association
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      WHERE association.team_member_profile_id = ${profileId}::uuid
        AND association.team_member_profile_revision_id = ${revisionId}::uuid
      ORDER BY asset.id FOR UPDATE OF asset
    `;
    for (const asset of rows) {
      if (asset.purpose !== 'CMS_CONTENT' || asset.scan_status !== 'CLEAN' || asset.visibility !== 'PUBLIC'
        || asset.public_delivery_blocked_at || asset.storage_delete_reserved_at
        || asset.storage_delete_started_at || asset.storage_deleted_at || !asset.storage_object_version
        || !asset.thumbnail_ready || !asset.display_ready) {
        throw new ConflictException({ code: 'TEAM_MEMBER_PUBLISH_MEDIA_NOT_READY' });
      }
    }
  }

  private normalizeAssociations(input: TeamMemberMediaAssociationDto[]): TeamMemberMediaAssociationDto[] {
    const associations = (input ?? []).map(item => {
      const altText = item.altText?.trim() || null;
      const caption = item.caption?.trim() || null;
      this.assertPlainText(altText, 'TEAM_MEMBER_MEDIA_TEXT_MUST_BE_PLAIN_TEXT');
      this.assertPlainText(caption, 'TEAM_MEMBER_MEDIA_TEXT_MUST_BE_PLAIN_TEXT');
      return {
        mediaAssetId: item.mediaAssetId, usageRole: item.usageRole,
        sortOrder: item.sortOrder, altText, caption,
      };
    });
    if (associations.filter(item => item.usageRole === 'PORTRAIT').length > 1) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_MULTIPLE_PORTRAITS' });
    }
    if (new Set(associations.map(item => item.mediaAssetId)).size !== associations.length) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_MEDIA_DUPLICATE' });
    }
    return associations.sort((a, b) => a.mediaAssetId.localeCompare(b.mediaAssetId));
  }

  private toSnapshot(input: TeamMemberContentDto): ContentSnapshot {
    const displayName = input.displayName?.trim() ?? '';
    if (!displayName || displayName.length > 180) throw new BadRequestException({ code: 'TEAM_MEMBER_NAME_INVALID' });
    this.assertPlainText(displayName, 'TEAM_MEMBER_NAME_MUST_BE_PLAIN_TEXT');
    const biography = input.biography?.trim() || null;
    this.assertPlainText(biography, 'TEAM_MEMBER_BIOGRAPHY_MUST_BE_PLAIN_TEXT');
    const roleLabel = input.roleLabel?.trim() || null;
    const experienceLabel = input.experienceLabel?.trim() || null;
    this.assertPlainText(roleLabel, 'TEAM_MEMBER_LABEL_MUST_BE_PLAIN_TEXT');
    this.assertPlainText(experienceLabel, 'TEAM_MEMBER_LABEL_MUST_BE_PLAIN_TEXT');
    const year = input.experienceStartYear ?? null;
    if (year !== null && (year < 1900 || year > new Date().getFullYear())) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_EXPERIENCE_YEAR_INVALID' });
    }
    const ratingValue = input.ratingValue ?? null;
    const reviewCount = input.reviewCount ?? null;
    if ((ratingValue === null) !== (reviewCount === null)) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_RATING_PAIR_INVALID' });
    }
    const specialties = (input.specialties ?? []).map(value => value.trim());
    specialties.forEach(value => this.assertPlainText(value, 'TEAM_MEMBER_SPECIALTY_MUST_BE_PLAIN_TEXT'));
    if (specialties.some(value => !value || value.length > 120) || specialties.length > 20
      || new Set(specialties).size !== specialties.length) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_SPECIALTIES_INVALID' });
    }
    const credentials = (input.credentials ?? []).map(item => {
      const name = item.name.trim();
      const issuer = item.issuer?.trim() || null;
      const displayNote = item.displayNote?.trim() || null;
      this.assertPlainText(name, 'TEAM_MEMBER_CREDENTIAL_MUST_BE_PLAIN_TEXT');
      this.assertPlainText(issuer, 'TEAM_MEMBER_CREDENTIAL_MUST_BE_PLAIN_TEXT');
      this.assertPlainText(displayNote, 'TEAM_MEMBER_CREDENTIAL_MUST_BE_PLAIN_TEXT');
      return { name, issuer, year: item.year ?? null, displayNote };
    });
    if (credentials.length > 30 || credentials.some(item => !item.name || item.name.length > 180
      || (item.year !== null && (item.year < 1900 || item.year > new Date().getFullYear())))) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_CREDENTIALS_INVALID' });
    }
    return {
      displayName, roleLabel, biography, experienceLabel, experienceStartYear: year,
      tripCount: input.tripCount ?? null, ratingValue, reviewCount, specialties, credentials,
    };
  }

  private assertPlainText(value: string | null | undefined, code: string): void {
    if (value && /<\/?[a-z][^>]*>/i.test(value)) {
      throw new BadRequestException({ code });
    }
  }

  private async enqueue(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    eventType: string, profileId: string, version: number, payload: Record<string, unknown>,
  ) {
    const deduplicationKey = `${eventType}:${profileId}:${version}`;
    await tx.$executeRaw`
      INSERT INTO outbox_messages (
        deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
      ) VALUES (
        ${deduplicationKey}, ${eventType}, 1, 'TEAM_MEMBER_PROFILE', ${profileId}::uuid,
        ${JSON.stringify(payload)}::jsonb, 'PENDING'
      ) ON CONFLICT (deduplication_key) DO NOTHING
    `;
  }

  private validateSlug(slug: string) {
    if (!slug || slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new BadRequestException({ code: 'TEAM_MEMBER_SLUG_INVALID' });
    }
  }

  private isCategory(value: string): value is CategoryCode {
    return ['GUIDE', 'ASSISTANT', 'PORTER', 'DOCUMENTER', 'ADMIN'].includes(value);
  }

  private parseInteger(value: string | undefined, fallback: number, min: number, max: number, code: string) {
    if (value === undefined || value === '') return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
      throw new BadRequestException({ code });
    }
    return parsed;
  }

  private assertIdempotencyKey(value: string) {
    if (!value || value.length > 200 || /[\u0000-\u001f\u007f]/.test(value)) {
      throw new BadRequestException({ code: 'INVALID_IDEMPOTENCY_KEY' });
    }
  }

  private hash(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }
}
