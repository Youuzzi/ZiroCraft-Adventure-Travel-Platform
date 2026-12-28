import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { MediaPublicReadDatabase } from '../../../../src/modules/media/media-public-read.database.js';
import { MediaDeliveryService } from '../../../../src/modules/media/media-delivery.service.js';
import type { MediaPublicDeliveryGateway } from '../../../../src/modules/media/media-public-delivery.gateway.js';

const row = {
  media_asset_id: '11111111-1111-4111-8111-111111111111',
  usage_role: 'HERO',
  alt_text: 'Pemandangan gunung',
  caption: 'Perjalanan',
  storage_key: 'private/derived/asset-1/display',
  storage_object_version: 'display-version-001',
};

function setup(rows: Array<typeof row> = [row]) {
  const query = vi.fn(async (strings: TemplateStringsArray) => {
    void strings;
    return rows;
  });
  const client = { $queryRaw: query };
  const database = {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    get client() {
      return client;
    },
  } as unknown as MediaPublicReadDatabase;
  const gateway = {
    createPublicReference: vi.fn(async () => ({
      url: 'https://cdn.example.invalid/media/opaque-image',
      objectVersion: row.storage_object_version,
    })),
  } as unknown as MediaPublicDeliveryGateway;
  return { service: new MediaDeliveryService(database, gateway), database, gateway, query };
}

afterEach(() => vi.unstubAllEnvs());

describe('MediaDeliveryService', () => {
  it('resolves CMS Page media only through a currently published revision and safe variant', async () => {
    vi.stubEnv(
      'MEDIA_PUBLIC_READ_DATABASE_URL',
      'postgresql://media_public_delivery_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, database, gateway, query } = setup();

    await expect(
      service.resolveCmsPageMedia({
        pageRevisionId: '22222222-2222-4222-8222-222222222222',
        mediaAssetId: row.media_asset_id,
        usageRole: 'HERO',
      }),
    ).resolves.toEqual({
      url: 'https://cdn.example.invalid/media/opaque-image',
      usageRole: 'HERO',
      altText: 'Pemandangan gunung',
      caption: 'Perjalanan',
    });
    expect(database.connect).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]?.[0].join(' ')).toContain("owner.status = 'PUBLISHED'");
    expect(query.mock.calls[0]?.[0].join(' ')).toContain("asset.scan_status = 'CLEAN'");
    expect(query.mock.calls[0]?.[0].join(' ')).toContain(
      'asset.public_delivery_blocked_at IS NULL',
    );
    expect(query.mock.calls[0]?.[0].join(' ')).toContain(
      "required_thumbnail.profile = 'PUBLIC_THUMBNAIL'",
    );
    expect(query.mock.calls[0]?.[0].join(' ')).toContain(
      "required_display.profile = 'PUBLIC_DISPLAY'",
    );
    expect(gateway.createPublicReference).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaAssetId: row.media_asset_id,
        storageKey: row.storage_key,
        objectVersion: row.storage_object_version,
        profile: 'PUBLIC_DISPLAY',
      }),
    );
  });

  it('resolves SiteConfiguration and Catalog through their own published revision associations', async () => {
    vi.stubEnv(
      'MEDIA_PUBLIC_READ_DATABASE_URL',
      'postgresql://media_public_delivery_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, query } = setup();
    await service.resolveCmsSiteConfigurationMedia({
      revisionId: '22222222-2222-4222-8222-222222222222',
      mediaAssetId: row.media_asset_id,
      usageRole: 'LOGO',
    });
    expect(query.mock.calls[0]?.[0].join(' ')).toContain('site_configuration_revision_media');
    const { service: catalogService, query: catalogQuery } = setup();
    await catalogService.resolveCatalogTravelProductMedia({
      travelProductRevisionId: '33333333-3333-4333-8333-333333333333',
      mediaAssetId: row.media_asset_id,
      usageRole: 'GALLERY',
    });
    expect(catalogQuery.mock.calls[0]?.[0].join(' ')).toContain('travel_product_revision_media');
    expect(catalogQuery.mock.calls[0]?.[0].join(' ')).toContain(
      "asset.purpose = 'CATALOG_CONTENT'",
    );
  });

  it('resolves Team Directory media only for an ACTIVE owner and its published revision pointer', async () => {
    vi.stubEnv(
      'MEDIA_PUBLIC_READ_DATABASE_URL',
      'postgresql://media_public_delivery_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, query } = setup();

    await service.resolveTeamMemberProfileMedia({
      teamMemberProfileRevisionId: '66666666-6666-4666-8666-666666666666',
      mediaAssetId: row.media_asset_id,
      usageRole: 'PORTRAIT',
    });

    const sql = query.mock.calls[0]?.[0].join(' ');
    expect(sql).toContain('team_member_profile_revision_media');
    expect(sql).toContain("asset.purpose = 'CMS_CONTENT'");
    expect(sql).toContain("owner.status = 'ACTIVE'");
    expect(sql).toContain('owner.published_revision_id = revision.id');
    expect(sql).toContain("revision.status = 'PUBLISHED'");
    expect(sql).toContain("asset.purpose = 'CMS_CONTENT'");
    expect(sql).toContain('asset.public_delivery_blocked_at IS NULL');
  });

  it('authorizes each local public read against the current published owner and exact safe variant version', async () => {
    vi.stubEnv(
      'MEDIA_PUBLIC_READ_DATABASE_URL',
      'postgresql://media_public_delivery_worker:ci@localhost:5432/zirocraft_travel',
    );
    const expectedVersion = 'a'.repeat(64);
    const { service, query } = setup([{ ...row, storage_object_version: expectedVersion }]);
    await expect(
      service.resolvePublishedMediaObject({
        mediaAssetId: row.media_asset_id,
        profile: 'PUBLIC_DISPLAY',
        objectVersion: expectedVersion,
      }),
    ).resolves.toEqual({ storageKey: row.storage_key, objectVersion: expectedVersion });
    const sql = query.mock.calls[0]?.[0].join(' ');
    expect(sql).toContain("asset.visibility = 'PUBLIC'");
    expect(sql).toContain("asset.scan_status = 'CLEAN'");
    expect(sql).toContain('asset.public_delivery_blocked_at IS NULL');
    expect(sql).toContain('asset.storage_delete_reserved_at IS NULL');
    expect(sql).toContain('owner.published_revision_id = revision.id');
    expect(sql).toContain('page_revision_media');
    expect(sql).toContain('site_configuration_revision_media');
    expect(sql).toContain('travel_product_revision_media');
    expect(sql).toContain('team_member_profile_revision_media');
    expect(sql).toContain('variant.storage_object_version =');
    expect(sql).toContain("asset.purpose = 'CMS_CONTENT'");
    expect(sql).toContain("asset.purpose = 'CATALOG_CONTENT'");
  });

  it('does not return a public URL when the published association gate yields no row', async () => {
    vi.stubEnv(
      'MEDIA_PUBLIC_READ_DATABASE_URL',
      'postgresql://media_public_delivery_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, gateway } = setup([]);

    await expect(
      service.resolveCmsPageMedia({
        pageRevisionId: '22222222-2222-4222-8222-222222222222',
        mediaAssetId: row.media_asset_id,
        usageRole: 'HERO',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(gateway.createPublicReference).not.toHaveBeenCalled();
  });
});
