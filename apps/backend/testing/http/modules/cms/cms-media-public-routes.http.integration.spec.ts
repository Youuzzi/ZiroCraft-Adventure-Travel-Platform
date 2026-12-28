import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../src/modules/identity-access/auth/auth.service.js';
import { CsrfTokenService } from '../../../../src/modules/identity-access/security/csrf-token.service.js';
import { MediaRuntimeService } from '../../../../src/modules/media/media-runtime.service.js';
import { MediaLibraryService } from '../../../../src/modules/media/media-library.service.js';
import { MediaVisibilityService } from '../../../../src/modules/media/media-visibility.service.js';
import { CmsMediaController } from '../../../../src/modules/cms/cms-media.controller.js';
import { CmsPagePublicController } from '../../../../src/modules/cms/cms-page-public.controller.js';
import { CmsPageService } from '../../../../src/modules/cms/cms-page.service.js';
import { TeamMemberProfilePublicController } from '../../../../src/modules/cms/team-profile-public.controller.js';
import { TeamMemberProfilePublicService } from '../../../../src/modules/cms/team-profile-public.service.js';

const sessionToken = 's'.repeat(43);
const csrfToken = 'c'.repeat(43);
const cookie = `zc_admin_session=${sessionToken}`;
const mediaId = '00000000-0000-4000-8000-000000000001';

describe('CMS media and public routes HTTP contract', () => {
  let app: INestApplication;
  let baseUrl: string;
  let currentUser: Record<string, unknown>;
  const runtime = {
    createCmsUploadIntent: vi
      .fn()
      .mockResolvedValue({ mediaAssetId: mediaId, uploadStatus: 'PENDING' }),
    completeCmsUpload: vi
      .fn()
      .mockResolvedValue({ mediaAssetId: mediaId, uploadStatus: 'UPLOADED' }),
  };
  const library = {
    listCmsMedia: vi.fn().mockResolvedValue({ data: [] }),
    getCmsMedia: vi.fn().mockResolvedValue({ mediaAssetId: mediaId }),
    requestCmsRescan: vi.fn().mockResolvedValue({ mediaAssetId: mediaId, scanStatus: 'PENDING' }),
  };
  const visibility = {
    makeCmsMediaPublic: vi.fn().mockResolvedValue({ mediaAssetId: mediaId, visibility: 'PUBLIC' }),
  };
  const pages = {
    getPublicPage: vi.fn().mockResolvedValue({ slug: 'about', templateKey: 'ABOUT' }),
  };
  const profiles = {
    publicList: vi.fn().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 }),
    publicDetail: vi.fn().mockResolvedValue({ slug: 'ayu-pratama', displayName: 'Ayu Pratama' }),
  };

  beforeEach(async () => {
    currentUser = {
      sessionId: 'session-1',
      userId: 'user-1',
      email: 'owner@example.test',
      displayName: 'Owner',
      permissions: ['cms.media.read', 'cms.media.upload', 'cms.media.manage'],
      mfaEnabled: true,
      mfaMethod: 'TOTP',
      mfaVerifiedAt: new Date().toISOString(),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [CmsMediaController, CmsPagePublicController, TeamMemberProfilePublicController],
      providers: [
        { provide: MediaRuntimeService, useValue: runtime },
        { provide: MediaLibraryService, useValue: library },
        { provide: MediaVisibilityService, useValue: visibility },
        { provide: CmsPageService, useValue: pages },
        { provide: TeamMemberProfilePublicService, useValue: profiles },
        { provide: AuthService, useValue: { authenticateSession: vi.fn(async () => currentUser) } },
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

  it('protects CMS Media Library list and detail with the dedicated read permission', async () => {
    const list = await fetch(`${baseUrl}/admin/cms/media`, { headers: { cookie } });
    expect(list.status).toBe(200);
    expect(list.headers.get('cache-control')).toBe('no-store');
    expect(library.listCmsMedia).toHaveBeenCalledOnce();

    const detail = await fetch(`${baseUrl}/admin/cms/media/${mediaId}`, { headers: { cookie } });
    expect(detail.status).toBe(200);
    expect(library.getCmsMedia).toHaveBeenCalledWith(mediaId);

    currentUser.permissions = [];
    const denied = await fetch(`${baseUrl}/admin/cms/media`, { headers: { cookie } });
    expect(denied.status).toBe(403);
  });

  it('requires upload permission and CSRF for CMS upload intent and completion', async () => {
    const upload = {
      originalFilename: 'hero.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      checksumSha256: 'a'.repeat(64),
    };
    const blocked = await fetch(`${baseUrl}/admin/cms/media/upload-intents`, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        'idempotency-key': 'cms-media-upload-1',
      },
      body: JSON.stringify(upload),
    });
    expect(blocked.status).toBe(403);
    expect(runtime.createCmsUploadIntent).not.toHaveBeenCalled();

    const created = await fetch(`${baseUrl}/admin/cms/media/upload-intents`, {
      method: 'POST',
      headers: {
        cookie,
        'x-csrf-token': csrfToken,
        'content-type': 'application/json',
        'idempotency-key': 'cms-media-upload-1',
      },
      body: JSON.stringify(upload),
    });
    expect(created.status).toBe(201);
    expect(runtime.createCmsUploadIntent).toHaveBeenCalledOnce();

    const completedWithoutCsrf = await fetch(`${baseUrl}/admin/cms/media/${mediaId}/complete`, {
      method: 'POST',
      headers: { cookie },
    });
    expect(completedWithoutCsrf.status).toBe(403);
    expect(runtime.completeCmsUpload).not.toHaveBeenCalled();

    const completed = await fetch(`${baseUrl}/admin/cms/media/${mediaId}/complete`, {
      method: 'POST',
      headers: { cookie, 'x-csrf-token': csrfToken },
    });
    expect(completed.status).toBe(201);
    expect(runtime.completeCmsUpload).toHaveBeenCalledOnce();
  });

  it('requires media-manage permission and CSRF for rescan requests', async () => {
    const body = { reason: 'Meminta pemindaian ulang aset media.' };
    const blocked = await fetch(`${baseUrl}/admin/cms/media/${mediaId}/rescan`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json', 'idempotency-key': 'cms-rescan-1' },
      body: JSON.stringify(body),
    });
    expect(blocked.status).toBe(403);
    expect(library.requestCmsRescan).not.toHaveBeenCalled();

    const accepted = await fetch(`${baseUrl}/admin/cms/media/${mediaId}/rescan`, {
      method: 'POST',
      headers: {
        cookie,
        'x-csrf-token': csrfToken,
        'content-type': 'application/json',
        'idempotency-key': 'cms-rescan-1',
      },
      body: JSON.stringify(body),
    });
    expect(accepted.status).toBe(201);
    expect(library.requestCmsRescan).toHaveBeenCalledOnce();
  });

  it('requires recent MFA, media-manage permission, and CSRF before making CMS media public', async () => {
    const request = () =>
      fetch(`${baseUrl}/admin/cms/media/${mediaId}/make-public`, {
        method: 'POST',
        headers: {
          cookie,
          'x-csrf-token': csrfToken,
          'content-type': 'application/json',
          'idempotency-key': 'cms-media-public-1',
        },
        body: JSON.stringify({
          reason: 'Aset ini telah disetujui untuk dipublikasikan.',
          expectedUpdatedAt: '2026-12-13T12:00:00.000Z',
        }),
      });
    currentUser.mfaVerifiedAt = undefined;
    const withoutStepUp = await request();
    expect(withoutStepUp.status).toBe(403);
    expect(visibility.makeCmsMediaPublic).not.toHaveBeenCalled();

    currentUser.mfaVerifiedAt = new Date().toISOString();
    const accepted = await request();
    expect(accepted.status).toBe(201);
    expect(visibility.makeCmsMediaPublic).toHaveBeenCalledOnce();
  });

  it('serves public CMS pages without an admin session and returns page data', async () => {
    const response = await fetch(`${baseUrl}/public/pages/about`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ data: { slug: 'about', templateKey: 'ABOUT' } });
    expect(pages.getPublicPage).toHaveBeenCalledWith('about');
  });

  it('returns permanent redirects for renamed public CMS page slugs', async () => {
    pages.getPublicPage.mockResolvedValueOnce({ redirectTo: '/public/pages/new-about' });
    const response = await fetch(`${baseUrl}/public/pages/old-about`, { redirect: 'manual' });
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('/public/pages/new-about');
  });

  it('serves public Team Directory list and detail without an admin session', async () => {
    const list = await fetch(`${baseUrl}/public/team-members?page=1&pageSize=20`);
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      data: [],
      meta: { page: 1, pageSize: 20, totalItems: 0 },
    });
    expect(profiles.publicList).toHaveBeenCalledWith({
      page: '1',
      pageSize: '20',
      category: undefined,
    });

    const detail = await fetch(`${baseUrl}/public/team-members/ayu-pratama`);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      data: { slug: 'ayu-pratama', displayName: 'Ayu Pratama' },
    });
    expect(profiles.publicDetail).toHaveBeenCalledWith('ayu-pratama');
  });
});
