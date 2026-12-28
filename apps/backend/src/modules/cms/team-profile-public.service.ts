import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { MediaDeliveryService } from '../media/media-delivery.service.js';

type CategoryCode = 'GUIDE' | 'ASSISTANT' | 'PORTER' | 'DOCUMENTER' | 'ADMIN';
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
  credentials: Array<{
    name: string;
    issuer: string | null;
    year: number | null;
    displayNote: string | null;
  }>;
};
type MediaAssociationRow = {
  media_asset_id: string;
  usage_role: 'PORTRAIT' | 'GALLERY_IMAGE';
  sort_order: number;
  alt_text: string | null;
  caption: string | null;
};

@Injectable()
export class TeamMemberProfilePublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaDelivery: MediaDeliveryService,
  ) {}

  async publicList(query: {
    page?: string | undefined;
    pageSize?: string | undefined;
    category?: string | undefined;
  }) {
    const page = this.parseInteger(query.page, 1, 1, 100_000, 'TEAM_MEMBER_PAGE_INVALID');
    const pageSize = this.parseInteger(query.pageSize, 20, 1, 100, 'TEAM_MEMBER_PAGE_SIZE_INVALID');
    const values: unknown[] = [];
    let categoryFilter = '';
    if (query.category) {
      const category = query.category.trim().toUpperCase();
      if (!this.isCategory(category))
        throw new BadRequestException({ code: 'TEAM_MEMBER_CATEGORY_INVALID' });
      values.push(category);
      categoryFilter = `AND profile.category_code = $${values.length}`;
    }
    const totals = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `SELECT COUNT(*)::bigint AS total FROM team_member_profiles profile
       INNER JOIN team_member_profile_revisions revision ON revision.id = profile.published_revision_id
       WHERE profile.status = 'ACTIVE' AND revision.status = 'PUBLISHED' ${categoryFilter}`,
      ...values,
    );
    const total = Number(totals[0]?.total ?? 0n);
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        slug: string;
        category_code: CategoryCode;
        revision_id: string;
        content_snapshot: ContentSnapshot;
        portrait_media_asset_id: string | null;
      }>
    >(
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
      ...values,
      pageSize,
      (page - 1) * pageSize,
    );
    const items = await Promise.all(
      rows.map(async (row) => ({
        slug: row.slug,
        categoryCode: row.category_code,
        displayName: row.content_snapshot.displayName,
        roleLabel: row.content_snapshot.roleLabel,
        experienceLabel: row.content_snapshot.experienceLabel,
        experienceStartYear: row.content_snapshot.experienceStartYear,
        tripCount: row.content_snapshot.tripCount,
        ratingValue: row.content_snapshot.ratingValue,
        reviewCount: row.content_snapshot.reviewCount,
        specialties: row.content_snapshot.specialties,
        portrait: row.portrait_media_asset_id
          ? await this.resolvePublicTeamMemberMedia({
              teamMemberProfileRevisionId: row.revision_id,
              mediaAssetId: row.portrait_media_asset_id,
              usageRole: 'PORTRAIT',
            })
          : null,
      })),
    );
    return { page, pageSize, total, items };
  }

  async publicDetail(slug: string) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        slug: string;
        category_code: CategoryCode;
        revision_id: string;
        content_snapshot: ContentSnapshot;
      }>
    >`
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
    const resolvedMedia = await Promise.all(
      associations.map(async (association) => {
        const media = await this.resolvePublicTeamMemberMedia({
          teamMemberProfileRevisionId: profile.revision_id,
          mediaAssetId: association.media_asset_id,
          usageRole: association.usage_role,
        });
        return media
          ? {
              usageRole: association.usage_role,
              sortOrder: association.sort_order,
              altText: association.alt_text,
              caption: association.caption,
              media,
            }
          : null;
      }),
    );
    const media = resolvedMedia.filter((item): item is NonNullable<typeof item> => item !== null);
    const portrait = media.find((item) => item.usageRole === 'PORTRAIT')?.media ?? null;
    const gallery = media
      .filter((item) => item.usageRole === 'GALLERY_IMAGE')
      .map((item) => item.media);
    const credentials = profile.content_snapshot.credentials.map((item) =>
      [item.name, item.issuer, item.year, item.displayNote].filter(Boolean).join(' · '),
    );
    const whatsappNumber = await this.publishedWhatsappNumber();
    const cta = whatsappNumber
      ? {
          label: 'Konsultasi Private Trip',
          whatsappUrl: this.privateTripWhatsAppUrl(
            whatsappNumber,
            profile.content_snapshot.displayName,
          ),
        }
      : null;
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
    teamMemberProfileRevisionId: string;
    mediaAssetId: string;
    usageRole: string;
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

  private isCategory(value: string): value is CategoryCode {
    return ['GUIDE', 'ASSISTANT', 'PORTER', 'DOCUMENTER', 'ADMIN'].includes(value);
  }

  private parseInteger(
    value: string | undefined,
    fallback: number,
    min: number,
    max: number,
    code: string,
  ) {
    if (value === undefined || value === '') return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
      throw new BadRequestException({ code });
    }
    return parsed;
  }
}
