import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { TeamMemberProfileService } from '../../../../src/modules/cms/team-profile.service.js';
import { TeamMemberProfilePublicService } from '../../../../src/modules/cms/team-profile-public.service.js';
import { MediaPublicReadDatabase } from '../../../../src/modules/media/media-public-read.database.js';
import { MediaPublicDeliveryGateway } from '../../../../src/modules/media/media-public-delivery.gateway.js';
import { MediaDeliveryService } from '../../../../src/modules/media/media-delivery.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const userId = randomUUID();
const email = `team-media-${userId}@example.test`;
const mediaAssetId = randomUUID();
const storageVersion = `team-media-source-${mediaAssetId}`;
const displayVersion = `team-media-display-${mediaAssetId}`;
const thumbnailVersion = `team-media-thumbnail-${mediaAssetId}`;
const slug = `team-media-${userId}`;
const idempotencyKey = `team-media-create-${userId}`;
const context = () => ({
  requestId: randomUUID(),
  sourceIp: '127.0.0.1',
  userAgent: 'team-media-postgres-integration',
});
const contentSnapshot = {
  displayName: 'NUN Adventure Guide',
  roleLabel: 'Mountain Guide',
  biography: 'Experienced outdoor guide.',
  experienceLabel: '18 years',
  experienceStartYear: 2008,
  tripCount: 0,
  ratingValue: null,
  reviewCount: null,
  specialties: ['Mountain trekking'],
  credentials: [],
};

describe.skipIf(!enabled)(
  'Team Directory media publication and public delivery PostgreSQL integration',
  () => {
    const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
    const publicReadDatabase = new MediaPublicReadDatabase();
    const gateway = new MediaPublicDeliveryGateway();
    const delivery = new MediaDeliveryService(publicReadDatabase, gateway);
    const profiles = new TeamMemberProfileService(db, new AuditService(), {} as never);
    const publicProfiles = new TeamMemberProfilePublicService(db, delivery);
    let profileId: string | undefined;
    let revisionId: string | undefined;
    const originalFetch = globalThis.fetch;

    beforeAll(async () => {
      await db.$connect();
      await db.$executeRaw`
      INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
      VALUES (${userId}::uuid,${email},${email},'Team Media Integration','not-a-login-hash','ACTIVE')
    `;
      await db.$executeRaw`
      INSERT INTO media_assets (
        id, storage_key, original_filename, mime_type, size_bytes, checksum,
        purpose, visibility, scan_status, scan_engine, scan_engine_version,
        scan_result_code, scanned_at, storage_object_version
      ) VALUES (
        ${mediaAssetId}::uuid, ${'private/quarantine/cms_content/' + mediaAssetId},
        'team-portrait.png', 'image/png', 2048, ${'a'.repeat(64)},
        'CMS_CONTENT', 'PRIVATE', 'CLEAN', 'integration-scanner', '1.0.0',
        'NO_THREATS', clock_timestamp(), ${storageVersion}
      )
    `;
      await db.$executeRaw`
      INSERT INTO media_asset_variants (
        media_asset_id, profile, source_object_version, source_checksum,
        storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
      ) VALUES
        (${mediaAssetId}::uuid, 'PUBLIC_THUMBNAIL', ${storageVersion}, ${'a'.repeat(64)},
         ${'private/derived/' + mediaAssetId + '/thumbnail'}, ${thumbnailVersion},
         'image/png', 12000, ${'b'.repeat(64)}, 480, 320),
        (${mediaAssetId}::uuid, 'PUBLIC_DISPLAY', ${storageVersion}, ${'a'.repeat(64)},
         ${'private/derived/' + mediaAssetId + '/display'}, ${displayVersion},
         'image/png', 48000, ${'c'.repeat(64)}, 1200, 800)
    `;
    });

    afterAll(async () => {
      try {
        await publicReadDatabase.disconnect();
        await db.$transaction(async (tx) => {
          await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
          if (profileId) {
            await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='TEAM_MEMBER_PROFILE' AND entity_id=${profileId}::uuid`;
            await tx.$executeRaw`DELETE FROM outbox_messages WHERE aggregate_type='TEAM_MEMBER_PROFILE' AND aggregate_id=${profileId}::uuid`;
            await tx.$executeRaw`DELETE FROM team_member_profile_revision_media WHERE team_member_profile_id=${profileId}::uuid`;
            await tx.$executeRaw`UPDATE team_member_profiles SET status='INACTIVE',current_draft_revision_id=NULL,published_revision_id=NULL WHERE id=${profileId}::uuid`;
            await tx.$executeRaw`DELETE FROM team_member_profile_revisions WHERE team_member_profile_id=${profileId}::uuid`;
            await tx.$executeRaw`DELETE FROM team_member_profiles WHERE id=${profileId}::uuid`;
            await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope=${'cms.team_member.create:' + userId} AND idempotency_key=${idempotencyKey}`;
          }
          await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='MEDIA_ASSET' AND entity_id=${mediaAssetId}::uuid`;
          await tx.$executeRaw`DELETE FROM media_asset_variants WHERE media_asset_id=${mediaAssetId}::uuid`;
          await tx.$executeRaw`DELETE FROM media_assets WHERE id=${mediaAssetId}::uuid`;
          await tx.$executeRaw`DELETE FROM users WHERE id=${userId}::uuid`;
        });
      } finally {
        await db.$disconnect();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        globalThis.fetch = originalFetch;
      }
    });

    it('blocks private media at publish, then publishes and resolves only the pinned safe public variant', async () => {
      const initial = await profiles.create(
        {
          slug,
          categoryCode: 'GUIDE',
          contentSnapshot,
        },
        userId,
        idempotencyKey,
        context(),
      );
      profileId = initial.teamMemberProfileId;
      revisionId = initial.revisionId;
      await expect(
        profiles.create(
          { slug, categoryCode: 'GUIDE', contentSnapshot },
          userId,
          idempotencyKey,
          context(),
        ),
      ).resolves.toEqual({ ...initial, replayed: true });

      const draft = await profiles.updateDraft(
        profileId,
        {
          expectedRevisionId: revisionId,
          contentSnapshot,
          mediaAssociations: [
            {
              mediaAssetId,
              usageRole: 'PORTRAIT',
              sortOrder: 0,
              altText: 'NUN guide portrait',
            },
          ],
        },
        userId,
        context(),
      );
      revisionId = draft.revisionId;

      await expect(profiles.publish(profileId, revisionId, userId, context())).rejects.toThrowError(
        expect.objectContaining({
          response: { code: 'TEAM_MEMBER_PUBLISH_MEDIA_NOT_READY' },
        }),
      );

      await db.$executeRaw`
      UPDATE media_assets SET visibility='PUBLIC', updated_at=clock_timestamp()
      WHERE id=${mediaAssetId}::uuid
    `;

      const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { objectVersion: string };
        return new Response(
          JSON.stringify({
            url: 'https://cdn.example.test/media/' + encodeURIComponent(body.objectVersion),
            objectVersion: body.objectVersion,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      });
      vi.stubGlobal('fetch', fetchMock);
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('MEDIA_PUBLIC_READ_DATABASE_URL', process.env.DATABASE_URL!);
      vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_URL', 'https://delivery.example.test/');
      vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY', 'integration-only-key');

      await expect(
        profiles.publish(profileId, revisionId, userId, context()),
      ).resolves.toMatchObject({ teamMemberProfileId: profileId, revisionId, status: 'ACTIVE' });
      await expect(
        profiles.create(
          { slug, categoryCode: 'GUIDE', contentSnapshot },
          userId,
          idempotencyKey,
          context(),
        ),
      ).resolves.toEqual({ ...initial, replayed: true });
      const createdAudit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE action='CMS_TEAM_MEMBER_CREATED' AND entity_id=${profileId}::uuid
    `;
      expect(createdAudit[0]?.count).toBe(1);

      const detail = await publicProfiles.publicDetail(slug);
      expect(detail).toMatchObject({
        slug,
        displayName: 'NUN Adventure Guide',
        portrait: {
          url: 'https://cdn.example.test/media/' + encodeURIComponent(displayVersion),
          usageRole: 'PORTRAIT',
          altText: 'NUN guide portrait',
        },
        gallery: [],
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
        mediaAssetId,
        profile: 'PUBLIC_DISPLAY',
        storageKey: 'private/derived/' + mediaAssetId + '/display',
        objectVersion: displayVersion,
      });

      await db.$executeRaw`
      UPDATE media_assets SET public_delivery_blocked_at=clock_timestamp()
      WHERE id=${mediaAssetId}::uuid
    `;
      const blockedDetail = await publicProfiles.publicDetail(slug);
      expect(blockedDetail.portrait).toBeNull();
      expect(blockedDetail.gallery).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  },
);
