import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import type { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';
import type { TeamMemberContentDto } from '../../../../src/modules/cms/dto/team-member-content.dto.js';
import { UpdateTeamMemberProfileDraftDto } from '../../../../src/modules/cms/dto/update-team-member-profile-draft.dto.js';
import { TeamMemberProfileService } from '../../../../src/modules/cms/team-profile.service.js';

function createService(storageGateway = {} as MediaStorageGateway) {
  return new TeamMemberProfileService({} as PrismaService, {} as AuditService, storageGateway);
}

describe('TeamMemberProfileService', () => {
  it('normalizes an allowed Team Directory content snapshot and keeps zero trip count', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (
      input: TeamMemberContentDto,
    ) => Record<string, unknown>;
    const result = toSnapshot.call(service, {
      displayName: '  NUN Guide  ',
      roleLabel: 'Mountain Guide',
      biography: 'Experienced outdoor guide.',
      experienceLabel: '18 years',
      experienceStartYear: 2008,
      tripCount: 0,
      ratingValue: null,
      reviewCount: null,
      specialties: ['Mountain trekking'],
      credentials: [{ name: 'Outdoor First Aid', issuer: 'Training Provider', year: 2024 }],
    });

    expect(result).toMatchObject({
      displayName: 'NUN Guide',
      roleLabel: 'Mountain Guide',
      experienceStartYear: 2008,
      tripCount: 0,
      ratingValue: null,
      reviewCount: null,
      specialties: ['Mountain trekking'],
    });
  });

  it('rejects HTML in biography instead of storing executable markup', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (
      input: TeamMemberContentDto,
    ) => Record<string, unknown>;

    expect(() =>
      toSnapshot.call(service, {
        displayName: 'NUN Guide',
        biography: '<script>alert(1)</script>',
        specialties: [],
        credentials: [],
      }),
    ).toThrowError(
      expect.objectContaining({
        response: { code: 'TEAM_MEMBER_BIOGRAPHY_MUST_BE_PLAIN_TEXT' },
      }),
    );
  });

  it('requires rating value and review count to be supplied together', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (
      input: TeamMemberContentDto,
    ) => Record<string, unknown>;

    expect(() =>
      toSnapshot.call(service, {
        displayName: 'NUN Guide',
        ratingValue: 4.8,
        specialties: [],
        credentials: [],
      }),
    ).toThrowError(
      expect.objectContaining({
        response: { code: 'TEAM_MEMBER_RATING_PAIR_INVALID' },
      }),
    );
  });

  it('rejects markup in Team Directory fields rendered as plain text', () => {
    const service = createService();
    const toSnapshot = Reflect.get(service, 'toSnapshot') as (
      input: TeamMemberContentDto,
    ) => Record<string, unknown>;

    expect(() =>
      toSnapshot.call(service, {
        displayName: 'NUN Guide',
        specialties: ['<img src=x onerror=alert(1)>'],
        credentials: [],
      }),
    ).toThrowError(
      expect.objectContaining({
        response: { code: 'TEAM_MEMBER_SPECIALTY_MUST_BE_PLAIN_TEXT' },
      }),
    );
  });

  it('rejects markup in Team Directory media alt text and captions', () => {
    const service = createService();
    const normalize = Reflect.get(service, 'normalizeAssociations') as (
      input: Array<{
        mediaAssetId: string;
        usageRole: 'PORTRAIT' | 'GALLERY_IMAGE';
        sortOrder: number;
        altText?: string;
      }>,
    ) => unknown;

    expect(() =>
      normalize.call(service, [
        {
          mediaAssetId: '00000000-0000-4000-8000-000000000002',
          usageRole: 'PORTRAIT',
          sortOrder: 0,
          altText: '<svg onload=alert(1)>',
        },
      ]),
    ).toThrowError(
      expect.objectContaining({
        response: { code: 'TEAM_MEMBER_MEDIA_TEXT_MUST_BE_PLAIN_TEXT' },
      }),
    );
  });

  it('requires an explicit media association list when replacing a Team Directory draft', () => {
    const dto = plainToInstance(UpdateTeamMemberProfileDraftDto, {
      expectedRevisionId: null,
      contentSnapshot: { displayName: 'NUN Guide', specialties: [], credentials: [] },
    });

    expect(validateSync(dto).map((error) => error.property)).toContain('mediaAssociations');
  });
});
