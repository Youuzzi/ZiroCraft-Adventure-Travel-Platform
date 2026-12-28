import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { SessionAuthGuard } from '../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { REQUIRED_PERMISSIONS } from '../../../../src/modules/identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { StepUpGuard } from '../../../../src/modules/identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../../../../src/modules/identity-access/security/csrf.guard.js';
import { CmsPageAdminController } from '../../../../src/modules/cms/cms-page-admin.controller.js';

const routes = [
  ['list', 'cms.page.read'],
  ['get', 'cms.page.read'],
  ['create', 'cms.page.create'],
  ['preview', 'cms.page.preview'],
  ['updateDraft', 'cms.page.update'],
  ['renameSlug', 'cms.page.update'],
  ['publish', 'cms.page.publish'],
  ['unpublish', 'cms.page.publish'],
] as const;

describe('CmsPageAdminController authorization contract', () => {
  it('requires authenticated session and permission evaluation', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, CmsPageAdminController)).toEqual([
      SessionAuthGuard,
      PermissionsGuard,
    ]);
    expect(Reflect.getMetadata(PATH_METADATA, CmsPageAdminController)).toBe('admin/cms/pages');
  });

  it.each(routes)('%s requires its dedicated permission', (method, permission) => {
    expect(
      Reflect.getMetadata(REQUIRED_PERMISSIONS, CmsPageAdminController.prototype[method]),
    ).toEqual([permission]);
  });

  it.each(['create', 'updateDraft', 'renameSlug', 'publish', 'unpublish'] as const)(
    '%s requires CSRF',
    (method) => {
      expect(
        Reflect.getMetadata(GUARDS_METADATA, CmsPageAdminController.prototype[method]),
      ).toContain(CsrfGuard);
    },
  );

  it.each(['publish', 'unpublish'] as const)('%s requires fresh step-up', (method) => {
    const handler = CmsPageAdminController.prototype[method];
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(StepUpGuard);
    expect(Reflect.getMetadata('step_up_max_age_seconds', handler)).toBe(300);
  });
});
