import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import type { AuthenticatedUser } from '../../../../src/modules/identity-access/auth/auth.types.js';
import { MediaDeliveryDatabase } from '../../../../src/modules/media/media-delivery.database.js';
import { MediaVisibilityService } from '../../../../src/modules/media/media-visibility.service.js';

const assetId = '11111111-1111-4111-8111-111111111111';
const userId = '22222222-2222-4222-8222-222222222222';
const updatedAt = new Date('2026-12-12T22:00:00.000Z');
const user: AuthenticatedUser = {
  sessionId: '33333333-3333-4333-8333-333333333333',
  userId,
  email: 'admin@example.invalid',
  displayName: 'Admin',
  permissions: ['cms.media.manage'],
  mfaEnabled: true,
  mfaMethod: 'TOTP',
  mfaVerifiedAt: new Date().toISOString(),
};
const input = {
  reason: 'Approved for current published website content',
  expectedUpdatedAt: updatedAt.toISOString(),
  idempotencyKey: 'media-public-approval-001',
};
const asset = {
  id: assetId,
  purpose: 'CMS_CONTENT',
  visibility: 'PRIVATE',
  scan_status: 'CLEAN',
  public_delivery_blocked_at: null,
  storage_object_version: 'source-version-001',
  storage_delete_reserved_at: null,
  storage_delete_started_at: null,
  storage_deleted_at: null,
  updated_at: updatedAt,
};

function setup(
  options: {
    hasOwner?: boolean;
    deleted?: boolean;
    existingIdempotency?: boolean;
    safeVariants?: boolean;
    purpose?: 'CMS_CONTENT' | 'CATALOG_CONTENT';
  } = {},
) {
  const query = vi.fn(async (strings: TemplateStringsArray) => {
    const sql = strings.join(' ');
    if (sql.includes('FROM media_asset_variants'))
      return [{ ready_count: options.safeVariants === false ? 1 : 2 }];
    if (sql.includes('INSERT INTO idempotency_records')) {
      return options.existingIdempotency ? [] : [{ id: 'idempotency-row' }];
    }
    if (sql.includes('FROM idempotency_records')) {
      return [
        {
          request_hash: 'unused',
          response_reference: assetId,
          is_expired: false,
        },
      ];
    }
    if (sql.includes('FROM media_assets')) {
      return [
        {
          ...asset,
          purpose: options.purpose ?? asset.purpose,
          storage_delete_reserved_at: options.deleted ? new Date() : null,
        },
      ];
    }
    if (sql.includes('SELECT (')) return [{ has_owner: options.hasOwner ?? true }];
    if (sql.includes('UPDATE media_assets'))
      return [{ updated_at: new Date('2026-12-12T22:01:00.000Z') }];
    return [];
  });
  const execute = vi.fn(async () => 1);
  const tx = { $queryRaw: query, $executeRaw: execute };
  const client = {
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const database = {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    get client() {
      return client;
    },
  } as unknown as MediaDeliveryDatabase;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  return { service: new MediaVisibilityService(database, audit), database, audit, query, execute };
}

afterEach(() => vi.unstubAllEnvs());

describe('MediaVisibilityService', () => {
  it('promotes only a CLEAN CMS asset with an owner association and atomically audits/outboxes', async () => {
    vi.stubEnv(
      'MEDIA_DELIVERY_DATABASE_URL',
      'postgresql://media_delivery_manager_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, database, audit, execute } = setup();

    await expect(
      service.makeCmsMediaPublic(assetId, user, input, { requestId: 'visibility-test' }),
    ).resolves.toMatchObject({
      mediaAssetId: assetId,
      visibility: 'PUBLIC',
      replayed: false,
      alreadyPublic: false,
    });
    expect(database.connect).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'MEDIA_ASSET_PUBLIC_DELIVERY_APPROVED',
        entityId: assetId,
        outcome: 'SUCCESS',
      }),
    );
    expect(execute).toHaveBeenCalledOnce();
    await service.onModuleDestroy();
    expect(database.disconnect).toHaveBeenCalledOnce();
  });

  it('recognizes TeamMemberProfileRevisionMedia as a valid CMS owner association', async () => {
    vi.stubEnv(
      'MEDIA_DELIVERY_DATABASE_URL',
      'postgresql://media_delivery_manager_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, query } = setup();

    await service.makeCmsMediaPublic(assetId, user, input, { requestId: 'visibility-team-test' });

    const ownerQuery = query.mock.calls.find((call) => call[0].join(' ').includes('SELECT ('));
    expect(ownerQuery?.[0].join(' ')).toContain('team_member_profile_revision_media');
  });

  it('requires the Catalog-specific permission instead of reusing CMS permission', async () => {
    vi.stubEnv(
      'MEDIA_DELIVERY_DATABASE_URL',
      'postgresql://media_delivery_manager_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, database } = setup();

    await expect(
      service.makeCatalogMediaPublic(assetId, user, input, { requestId: 'visibility-test' }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_PERMISSION_REQUIRED' } });
    expect(database.connect).not.toHaveBeenCalled();
  });

  it('recognizes DestinationMedia as a valid Catalog owner association', async () => {
    vi.stubEnv(
      'MEDIA_DELIVERY_DATABASE_URL',
      'postgresql://media_delivery_manager_worker:ci@localhost:5432/zirocraft_travel',
    );
    const catalogUser = { ...user, permissions: ['catalog.product.media.manage'] };
    const { service, query } = setup({ purpose: 'CATALOG_CONTENT' });

    await service.makeCatalogMediaPublic(assetId, catalogUser, input, {
      requestId: 'visibility-destination-test',
    });

    const ownerQuery = query.mock.calls.find((call) => call[0].join(' ').includes('SELECT ('));
    expect(ownerQuery?.[0].join(' ')).toContain('destination_media');
  });

  it('requires a fresh TOTP step-up', async () => {
    const { service, database } = setup();
    const staleUser = { ...user, mfaVerifiedAt: new Date(Date.now() - 301_000).toISOString() };

    await expect(
      service.makeCmsMediaPublic(assetId, staleUser, input, { requestId: 'visibility-test' }),
    ).rejects.toMatchObject({ response: { code: 'MFA_STEP_UP_REQUIRED' } });
    expect(database.connect).not.toHaveBeenCalled();
  });

  it('rejects an asset with no CMS owner association', async () => {
    vi.stubEnv(
      'MEDIA_DELIVERY_DATABASE_URL',
      'postgresql://media_delivery_manager_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, audit, execute } = setup({ hasOwner: false });

    await expect(
      service.makeCmsMediaPublic(assetId, user, input, { requestId: 'visibility-test' }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_OWNER_ASSOCIATION_REQUIRED' } });
    expect(audit.record).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects public approval until both exact-source safe variants are ready', async () => {
    vi.stubEnv(
      'MEDIA_DELIVERY_DATABASE_URL',
      'postgresql://media_delivery_manager_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, audit, execute } = setup({ safeVariants: false });

    await expect(
      service.makeCmsMediaPublic(assetId, user, input, { requestId: 'visibility-test' }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_SAFE_VARIANTS_NOT_READY' } });
    expect(audit.record).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects deletion-reserved assets before changing visibility', async () => {
    vi.stubEnv(
      'MEDIA_DELIVERY_DATABASE_URL',
      'postgresql://media_delivery_manager_worker:ci@localhost:5432/zirocraft_travel',
    );
    const { service, audit, execute } = setup({ deleted: true });

    await expect(
      service.makeCmsMediaPublic(assetId, user, input, { requestId: 'visibility-test' }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_ASSET_DELETION_RESERVED' } });
    expect(audit.record).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });
});
