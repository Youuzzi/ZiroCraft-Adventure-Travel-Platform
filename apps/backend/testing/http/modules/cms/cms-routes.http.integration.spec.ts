import { ValidationPipe } from '@nestjs/common';
import { Readable } from 'node:stream';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../src/modules/identity-access/auth/auth.service.js';
import { CsrfTokenService } from '../../../../src/modules/identity-access/security/csrf-token.service.js';
import { CmsPageAdminController } from '../../../../src/modules/cms/cms-page-admin.controller.js';
import { CmsPageService } from '../../../../src/modules/cms/cms-page.service.js';
import { TeamMemberProfileAdminController } from '../../../../src/modules/cms/team-profile-admin.controller.js';
import { TeamMemberProfileService } from '../../../../src/modules/cms/team-profile.service.js';

const sessionToken = 's'.repeat(43);
const csrfToken = 'c'.repeat(43);
const cookie = `zc_admin_session=${sessionToken}`;

describe('CMS and Team Directory HTTP authorization', () => {
  let app: INestApplication;
  let baseUrl: string;
  let currentUser: Record<string, unknown>;
  const pages = {
    listAdmin: vi.fn().mockResolvedValue([]),
    getAdmin: vi.fn().mockResolvedValue({ id: 'page-1' }),
    create: vi.fn().mockResolvedValue({ id: 'page-1' }),
    preview: vi.fn().mockResolvedValue({ revisionId: 'revision-1' }),
    updateDraft: vi.fn().mockResolvedValue({ revisionId: 'revision-2' }),
    renameSlug: vi.fn(),
    publish: vi.fn().mockResolvedValue({ status: 'PUBLISHED' }),
    unpublish: vi.fn(),
  };
  const profiles = {
    listAdmin: vi.fn().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 }),
    getAdmin: vi.fn().mockResolvedValue({ id: 'profile-1' }),
    create: vi.fn().mockResolvedValue({ id: 'profile-1', status: 'DRAFT' }),
    streamPreviewMedia: vi.fn().mockResolvedValue({
      body: Readable.from([Buffer.from('preview-image')]),
      mimeType: 'image/jpeg',
      sizeBytes: 13,
    }),
    preview: vi.fn().mockResolvedValue({ revisionId: 'revision-1' }),
    updateDraft: vi.fn().mockResolvedValue({ revisionId: 'revision-2' }),
    publish: vi.fn().mockResolvedValue({ status: 'ACTIVE', revisionId: 'revision-2' }),
    unpublish: vi.fn().mockResolvedValue({ status: 'INACTIVE', revisionId: 'revision-2' }),
    archive: vi.fn().mockResolvedValue({ status: 'ARCHIVED', version: 3 }),
    reorder: vi.fn().mockResolvedValue({
      orderedProfileIds: ['00000000-0000-4000-8000-000000000001'],
      replayed: false,
    }),
  };

  beforeEach(async () => {
    currentUser = {
      sessionId: 'session-1',
      userId: 'user-1',
      email: 'owner@example.test',
      displayName: 'Owner',
      permissions: ['cms.page.read', 'cms.page.create', 'cms.page.publish', 'cms.team_member.read'],
      mfaEnabled: false,
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [CmsPageAdminController, TeamMemberProfileAdminController],
      providers: [
        { provide: CmsPageService, useValue: pages },
        { provide: TeamMemberProfileService, useValue: profiles },
        {
          provide: AuthService,
          useValue: { authenticateSession: vi.fn(async () => currentUser) },
        },
        {
          provide: CsrfTokenService,
          useValue: {
            verify: vi.fn((_session: string, supplied: string) => supplied === csrfToken),
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app.close();
    vi.clearAllMocks();
  });

  it('rejects unauthenticated and insufficiently authorized CMS requests at the HTTP boundary', async () => {
    const anonymous = await fetch(`${baseUrl}/admin/cms/pages`);
    expect(anonymous.status).toBe(401);

    currentUser.permissions = [];
    const forbidden = await fetch(`${baseUrl}/admin/cms/pages`, { headers: { cookie } });
    expect(forbidden.status).toBe(403);
  });

  it('serves the CMS page list only to an authenticated reader with no-store caching', async () => {
    const response = await fetch(`${baseUrl}/admin/cms/pages`, { headers: { cookie } });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ data: [] });
    expect(pages.listAdmin).toHaveBeenCalledOnce();
  });

  it('blocks CMS mutations without CSRF and accepts a valid session-bound token', async () => {
    const body = {
      slug: 'team',
      templateKey: 'TEAM_DIRECTORY',
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: 'Our Team' },
        mediaSlots: {},
      },
    };
    const blocked = await fetch(`${baseUrl}/admin/cms/pages`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', 'idempotency-key': 'cms-create-1' },
      body: JSON.stringify(body),
    });
    expect(blocked.status).toBe(403);
    expect(pages.create).not.toHaveBeenCalled();

    const accepted = await fetch(`${baseUrl}/admin/cms/pages`, {
      method: 'POST',
      headers: {
        cookie,
        'x-csrf-token': csrfToken,
        'content-type': 'application/json',
        'idempotency-key': 'cms-create-1',
      },
      body: JSON.stringify(body),
    });
    expect(accepted.status).toBe(201);
    expect(pages.create).toHaveBeenCalledOnce();
  });

  it('requires the dedicated update permission and CSRF for CMS draft changes', async () => {
    const pageId = '00000000-0000-4000-8000-000000000001';
    const body = {
      expectedRevisionId: '00000000-0000-4000-8000-000000000002',
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: 'Updated team page' },
        mediaSlots: {},
      },
    };
    currentUser.permissions = ['cms.page.read'];

    const withoutPermission = await fetch(`${baseUrl}/admin/cms/pages/${pageId}/draft`, {
      method: 'PUT',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(withoutPermission.status).toBe(403);
    expect(pages.updateDraft).not.toHaveBeenCalled();

    currentUser.permissions = ['cms.page.update'];
    const withoutCsrf = await fetch(`${baseUrl}/admin/cms/pages/${pageId}/draft`, {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(withoutCsrf.status).toBe(403);
    expect(pages.updateDraft).not.toHaveBeenCalled();

    const accepted = await fetch(`${baseUrl}/admin/cms/pages/${pageId}/draft`, {
      method: 'PUT',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toMatchObject({ data: { revisionId: 'revision-2' } });
    expect(pages.updateDraft).toHaveBeenCalledOnce();
  });

  it('accepts valid revision-bound media associations through the HTTP DTO boundary', async () => {
    currentUser.permissions = ['cms.page.update'];
    const response = await fetch(
      `${baseUrl}/admin/cms/pages/00000000-0000-4000-8000-000000000001/draft`,
      {
        method: 'PUT',
        headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedRevisionId: '00000000-0000-4000-8000-000000000002',
          contentSnapshot: {
            schemaVersion: 1,
            templateVersion: 1,
            content: { title: 'Updated team page' },
            mediaSlots: {},
          },
          mediaAssociations: [
            {
              mediaAssetId: '00000000-0000-4000-8000-000000000003',
              usageRole: 'HERO',
              sortOrder: 0,
              altText: 'Tim NUN ADVENTURE',
              caption: 'Tim pemandu',
            },
          ],
        }),
      },
    );

    expect(response.status).toBe(200);
    expect(pages.updateDraft).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      expect.objectContaining({ content: { title: 'Updated team page' } }),
      [
        {
          mediaAssetId: '00000000-0000-4000-8000-000000000003',
          usageRole: 'HERO',
          sortOrder: 0,
          altText: 'Tim NUN ADVENTURE',
          caption: 'Tim pemandu',
        },
      ],
      'user-1',
      expect.any(Object),
    );
  });

  it('rejects invalid media association roles and storage fields at the HTTP boundary', async () => {
    currentUser.permissions = ['cms.page.update'];
    const response = await fetch(
      `${baseUrl}/admin/cms/pages/00000000-0000-4000-8000-000000000001/draft`,
      {
        method: 'PUT',
        headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedRevisionId: '00000000-0000-4000-8000-000000000002',
          contentSnapshot: {
            schemaVersion: 1,
            templateVersion: 1,
            content: { title: 'Updated team page' },
            mediaSlots: {},
          },
          mediaAssociations: [
            {
              mediaAssetId: '00000000-0000-4000-8000-000000000003',
              usageRole: 'PRIVATE_STORAGE',
              sortOrder: 0,
              storageKey: 'private/customer-file.jpg',
            },
          ],
        }),
      },
    );

    expect(response.status).toBe(400);
    expect(pages.updateDraft).not.toHaveBeenCalled();
  });

  it('requires recent MFA step-up for CMS publication', async () => {
    const request = () =>
      fetch(`${baseUrl}/admin/cms/pages/00000000-0000-4000-8000-000000000001/publish`, {
        method: 'POST',
        headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevisionId: '00000000-0000-4000-8000-000000000002' }),
      });

    const blocked = await request();
    expect(blocked.status).toBe(403);
    expect(pages.publish).not.toHaveBeenCalled();

    currentUser.mfaEnabled = true;
    currentUser.mfaMethod = 'TOTP';
    currentUser.mfaVerifiedAt = new Date().toISOString();
    const accepted = await request();
    expect(accepted.status).toBe(201);
    expect(pages.publish).toHaveBeenCalledOnce();
  });

  it('accepts valid Team Directory media associations through the HTTP DTO boundary', async () => {
    currentUser.permissions = ['cms.team_member.update'];
    const body = {
      contentSnapshot: {
        displayName: 'Ayu Pratama',
        roleLabel: 'Mountain Guide',
        specialties: ['Hiking'],
        credentials: [{ name: 'First Aid', issuer: 'Training Provider', year: 2025 }],
      },
      mediaAssociations: [
        {
          mediaAssetId: '00000000-0000-4000-8000-000000000003',
          usageRole: 'PORTRAIT',
          sortOrder: 0,
          altText: 'Ayu Pratama',
          caption: 'Pemandu NUN ADVENTURE',
        },
      ],
    };
    const response = await fetch(
      `${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/draft`,
      {
        method: 'PUT',
        headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
    );

    expect(response.status).toBe(200);
    expect(profiles.updateDraft).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      expect.objectContaining({
        contentSnapshot: expect.objectContaining({ displayName: 'Ayu Pratama' }),
        mediaAssociations: [
          {
            mediaAssetId: '00000000-0000-4000-8000-000000000003',
            usageRole: 'PORTRAIT',
            sortOrder: 0,
            altText: 'Ayu Pratama',
            caption: 'Pemandu NUN ADVENTURE',
          },
        ],
      }),
      'user-1',
      expect.any(Object),
    );
  });

  it('rejects invalid Team Directory media roles and client-supplied storage locators', async () => {
    currentUser.permissions = ['cms.team_member.update'];
    const response = await fetch(
      `${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/draft`,
      {
        method: 'PUT',
        headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
        body: JSON.stringify({
          contentSnapshot: { displayName: 'Ayu Pratama', specialties: [], credentials: [] },
          mediaAssociations: [
            {
              mediaAssetId: '00000000-0000-4000-8000-000000000003',
              usageRole: 'PRIVATE_STORAGE',
              sortOrder: 0,
              storageKey: 'private/customer-file.jpg',
            },
          ],
        }),
      },
    );

    expect(response.status).toBe(400);
    expect(profiles.updateDraft).not.toHaveBeenCalled();
  });

  it('requires permission, CSRF, and recent MFA before publishing or archiving Team Directory profiles', async () => {
    const profileId = '00000000-0000-4000-8000-000000000001';
    const revisionId = '00000000-0000-4000-8000-000000000002';
    currentUser.permissions = ['cms.team_member.publish', 'cms.team_member.archive'];

    const publish = () =>
      fetch(`${baseUrl}/admin/team-members/${profileId}/publish`, {
        method: 'POST',
        headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevisionId: revisionId }),
      });
    const publishWithoutStepUp = await publish();
    expect(publishWithoutStepUp.status).toBe(403);
    expect(profiles.publish).not.toHaveBeenCalled();

    currentUser.mfaEnabled = true;
    currentUser.mfaMethod = 'TOTP';
    currentUser.mfaVerifiedAt = new Date().toISOString();
    const published = await publish();
    expect(published.status).toBe(201);
    expect(profiles.publish).toHaveBeenCalledWith(
      profileId,
      revisionId,
      'user-1',
      expect.any(Object),
    );

    const archive = () =>
      fetch(`${baseUrl}/admin/team-members/${profileId}/archive`, {
        method: 'POST',
        headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
        body: JSON.stringify({ expectedVersion: 2, reason: 'Profil tidak lagi digunakan.' }),
      });
    const archived = await archive();
    expect(archived.status).toBe(201);
    expect(profiles.archive).toHaveBeenCalledWith(
      profileId,
      2,
      'Profil tidak lagi digunakan.',
      'user-1',
      expect.any(Object),
    );
  });

  it('requires the publish permission, CSRF, and recent MFA before unpublishing Team Directory profiles', async () => {
    const profileId = '00000000-0000-4000-8000-000000000001';
    const revisionId = '00000000-0000-4000-8000-000000000002';
    currentUser.permissions = ['cms.team_member.read', 'cms.team_member.publish'];
    currentUser.mfaEnabled = true;
    currentUser.mfaMethod = 'TOTP';
    currentUser.mfaVerifiedAt = new Date().toISOString();

    const withoutCsrf = await fetch(`${baseUrl}/admin/team-members/${profileId}/unpublish`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ expectedPublishedRevisionId: revisionId }),
    });
    expect(withoutCsrf.status).toBe(403);
    expect(profiles.unpublish).not.toHaveBeenCalled();

    const accepted = await fetch(`${baseUrl}/admin/team-members/${profileId}/unpublish`, {
      method: 'POST',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
      body: JSON.stringify({ expectedPublishedRevisionId: revisionId }),
    });
    expect(accepted.status).toBe(201);
    expect(profiles.unpublish).toHaveBeenCalledWith(
      profileId,
      revisionId,
      'user-1',
      expect.any(Object),
    );
  });

  it('requires reorder permission and CSRF before changing Team Directory order', async () => {
    const profileId = '00000000-0000-4000-8000-000000000001';
    currentUser.permissions = ['cms.team_member.read', 'cms.team_member.reorder'];
    const body = {
      orderedProfileIds: [profileId],
      expectedVersions: { [profileId]: 2 },
    };
    const withoutCsrf = await fetch(`${baseUrl}/admin/team-members/order`, {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json', 'idempotency-key': 'team-order-1' },
      body: JSON.stringify(body),
    });
    expect(withoutCsrf.status).toBe(403);
    expect(profiles.reorder).not.toHaveBeenCalled();

    const accepted = await fetch(`${baseUrl}/admin/team-members/order`, {
      method: 'PUT',
      headers: {
        cookie,
        'x-csrf-token': csrfToken,
        'content-type': 'application/json',
        'idempotency-key': 'team-order-1',
      },
      body: JSON.stringify(body),
    });
    expect(accepted.status).toBe(200);
    expect(profiles.reorder).toHaveBeenCalledWith(
      [profileId],
      { [profileId]: 2 },
      'user-1',
      'team-order-1',
      expect.any(Object),
    );
  });

  it('keeps Team Directory admin reads protected and does not let ordinary read permission preview drafts', async () => {
    const denied = await fetch(
      `${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/preview`,
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ revisionId: '00000000-0000-4000-8000-000000000002' }),
      },
    );
    expect(denied.status).toBe(403);
    expect(profiles.preview).not.toHaveBeenCalled();

    currentUser.permissions = ['cms.team_member.preview'];
    const allowed = await fetch(
      `${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/preview`,
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ revisionId: '00000000-0000-4000-8000-000000000002' }),
      },
    );
    expect(allowed.status).toBe(201);
    expect(profiles.preview).toHaveBeenCalledOnce();
  });

  it('covers CMS Page detail, preview, slug rename, and unpublish HTTP routes', async () => {
    const pageId = '00000000-0000-4000-8000-000000000001';
    const revisionId = '00000000-0000-4000-8000-000000000002';
    currentUser.permissions = ['cms.page.read'];
    const detail = await fetch(`${baseUrl}/admin/cms/pages/${pageId}`, { headers: { cookie } });
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ data: { id: 'page-1' } });
    expect(pages.getAdmin).toHaveBeenCalledWith(pageId);

    currentUser.permissions = ['cms.page.preview'];
    const preview = await fetch(`${baseUrl}/admin/cms/pages/${pageId}/preview`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ revisionId }),
    });
    expect(preview.status).toBe(201);
    expect(pages.preview).toHaveBeenCalledWith(pageId, revisionId, 'user-1', expect.any(Object));

    currentUser.permissions = ['cms.page.update'];
    const renameBody = { newSlug: 'our-team', expectedRevisionId: revisionId };
    const renameDenied = await fetch(`${baseUrl}/admin/cms/pages/${pageId}/rename-slug`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(renameBody),
    });
    expect(renameDenied.status).toBe(403);
    expect(pages.renameSlug).not.toHaveBeenCalled();
    const renamed = await fetch(`${baseUrl}/admin/cms/pages/${pageId}/rename-slug`, {
      method: 'POST',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
      body: JSON.stringify(renameBody),
    });
    expect(renamed.status).toBe(201);
    expect(pages.renameSlug).toHaveBeenCalledWith(
      pageId,
      'our-team',
      revisionId,
      'user-1',
      expect.any(Object),
    );

    currentUser.permissions = ['cms.page.publish'];
    currentUser.mfaEnabled = true;
    currentUser.mfaMethod = 'TOTP';
    currentUser.mfaVerifiedAt = new Date().toISOString();
    const unpublish = await fetch(`${baseUrl}/admin/cms/pages/${pageId}/unpublish`, {
      method: 'POST',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
      body: JSON.stringify({ expectedPublishedRevisionId: revisionId }),
    });
    expect(unpublish.status).toBe(201);
    expect(pages.unpublish).toHaveBeenCalledWith(pageId, revisionId, 'user-1', expect.any(Object));
  });

  it('covers Team Directory create, list, detail, and private preview-media HTTP routes', async () => {
    const profileId = '00000000-0000-4000-8000-000000000001';
    const mediaAssetId = '00000000-0000-4000-8000-000000000003';
    const revisionId = '00000000-0000-4000-8000-000000000002';
    currentUser.permissions = ['cms.team_member.read'];
    const list = await fetch(
      `${baseUrl}/admin/team-members?page=2&pageSize=10&category=GUIDE&status=ACTIVE&search=Ayu`,
      { headers: { cookie } },
    );
    expect(list.status).toBe(200);
    expect(profiles.listAdmin).toHaveBeenCalledWith({
      page: '2',
      pageSize: '10',
      category: 'GUIDE',
      status: 'ACTIVE',
      search: 'Ayu',
    });
    const detail = await fetch(`${baseUrl}/admin/team-members/${profileId}`, {
      headers: { cookie },
    });
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ data: { id: 'profile-1' } });
    expect(profiles.getAdmin).toHaveBeenCalledWith(profileId);

    currentUser.permissions = ['cms.team_member.create'];
    const createBody = {
      slug: 'ayu-pratama',
      categoryCode: 'GUIDE',
      contentSnapshot: {
        displayName: 'Ayu Pratama',
        roleLabel: 'Mountain Guide',
        specialties: ['Hiking'],
        credentials: [],
      },
    };
    const createWithoutCsrf = await fetch(`${baseUrl}/admin/team-members`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', 'idempotency-key': 'team-create-1' },
      body: JSON.stringify(createBody),
    });
    expect(createWithoutCsrf.status).toBe(403);
    expect(profiles.create).not.toHaveBeenCalled();
    const created = await fetch(`${baseUrl}/admin/team-members`, {
      method: 'POST',
      headers: {
        cookie,
        'x-csrf-token': csrfToken,
        'content-type': 'application/json',
        'idempotency-key': 'team-create-1',
      },
      body: JSON.stringify(createBody),
    });
    expect(created.status).toBe(201);
    expect(profiles.create).toHaveBeenCalledWith(
      createBody,
      'user-1',
      'team-create-1',
      expect.any(Object),
    );

    currentUser.permissions = ['cms.team_member.preview'];
    const previewMedia = await fetch(
      `${baseUrl}/admin/team-members/${profileId}/preview-media/${mediaAssetId}?revisionId=${revisionId}`,
      { headers: { cookie } },
    );
    expect(previewMedia.status).toBe(200);
    expect(previewMedia.headers.get('cache-control')).toContain('private');
    expect(previewMedia.headers.get('x-content-type-options')).toBe('nosniff');
    expect(previewMedia.headers.get('content-type')).toContain('image/jpeg');
    expect(await previewMedia.text()).toBe('preview-image');
    expect(profiles.streamPreviewMedia).toHaveBeenCalledWith(profileId, revisionId, mediaAssetId);
  });
});
