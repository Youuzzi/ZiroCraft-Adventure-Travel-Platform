import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../identity-access/auth/auth.service.js';
import { CsrfTokenService } from '../identity-access/security/csrf-token.service.js';
import { CmsPageAdminController } from './cms-page-admin.controller.js';
import { CmsPageService } from './cms-page.service.js';
import { TeamMemberProfileAdminController } from './team-member-profile-admin.controller.js';
import { TeamMemberProfileService } from './team-member-profile.service.js';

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
    preview: vi.fn().mockResolvedValue({ revisionId: 'revision-1' }),
    updateDraft: vi.fn().mockResolvedValue({ revisionId: 'revision-2' }),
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
          useValue: { verify: vi.fn((_session: string, supplied: string) => supplied === csrfToken) },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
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
    const response = await fetch(`${baseUrl}/admin/cms/pages/00000000-0000-4000-8000-000000000001/draft`, {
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
        mediaAssociations: [{
          mediaAssetId: '00000000-0000-4000-8000-000000000003',
          usageRole: 'HERO',
          sortOrder: 0,
          altText: 'Tim NUN ADVENTURE',
          caption: 'Tim pemandu',
        }],
      }),
    });

    expect(response.status).toBe(200);
    expect(pages.updateDraft).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      expect.objectContaining({ content: { title: 'Updated team page' } }),
      [{
        mediaAssetId: '00000000-0000-4000-8000-000000000003',
        usageRole: 'HERO',
        sortOrder: 0,
        altText: 'Tim NUN ADVENTURE',
        caption: 'Tim pemandu',
      }],
      'user-1',
      expect.any(Object),
    );
  });

  it('rejects invalid media association roles and storage fields at the HTTP boundary', async () => {
    currentUser.permissions = ['cms.page.update'];
    const response = await fetch(`${baseUrl}/admin/cms/pages/00000000-0000-4000-8000-000000000001/draft`, {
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
        mediaAssociations: [{
          mediaAssetId: '00000000-0000-4000-8000-000000000003',
          usageRole: 'PRIVATE_STORAGE',
          sortOrder: 0,
          storageKey: 'private/customer-file.jpg',
        }],
      }),
    });

    expect(response.status).toBe(400);
    expect(pages.updateDraft).not.toHaveBeenCalled();
  });

  it('requires recent MFA step-up for CMS publication', async () => {
    const request = () => fetch(`${baseUrl}/admin/cms/pages/00000000-0000-4000-8000-000000000001/publish`, {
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
      mediaAssociations: [{
        mediaAssetId: '00000000-0000-4000-8000-000000000003',
        usageRole: 'PORTRAIT',
        sortOrder: 0,
        altText: 'Ayu Pratama',
        caption: 'Pemandu NUN ADVENTURE',
      }],
    };
    const response = await fetch(`${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/draft`, {
      method: 'PUT',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    expect(response.status).toBe(200);
    expect(profiles.updateDraft).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      expect.objectContaining({
        contentSnapshot: expect.objectContaining({ displayName: 'Ayu Pratama' }),
        mediaAssociations: [{
          mediaAssetId: '00000000-0000-4000-8000-000000000003',
          usageRole: 'PORTRAIT',
          sortOrder: 0,
          altText: 'Ayu Pratama',
          caption: 'Pemandu NUN ADVENTURE',
        }],
      }),
      'user-1',
      expect.any(Object),
    );
  });

  it('rejects invalid Team Directory media roles and client-supplied storage locators', async () => {
    currentUser.permissions = ['cms.team_member.update'];
    const response = await fetch(`${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/draft`, {
      method: 'PUT',
      headers: { cookie, 'x-csrf-token': csrfToken, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentSnapshot: { displayName: 'Ayu Pratama', specialties: [], credentials: [] },
        mediaAssociations: [{
          mediaAssetId: '00000000-0000-4000-8000-000000000003',
          usageRole: 'PRIVATE_STORAGE',
          sortOrder: 0,
          storageKey: 'private/customer-file.jpg',
        }],
      }),
    });

    expect(response.status).toBe(400);
    expect(profiles.updateDraft).not.toHaveBeenCalled();
  });

  it('keeps Team Directory admin reads protected and does not let ordinary read permission preview drafts', async () => {
    const denied = await fetch(`${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/preview`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ revisionId: '00000000-0000-4000-8000-000000000002' }),
    });
    expect(denied.status).toBe(403);
    expect(profiles.preview).not.toHaveBeenCalled();

    currentUser.permissions = ['cms.team_member.preview'];
    const allowed = await fetch(`${baseUrl}/admin/team-members/00000000-0000-4000-8000-000000000001/preview`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ revisionId: '00000000-0000-4000-8000-000000000002' }),
    });
    expect(allowed.status).toBe(201);
    expect(profiles.preview).toHaveBeenCalledOnce();
  });
});
