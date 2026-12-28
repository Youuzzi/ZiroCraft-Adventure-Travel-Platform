import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { SessionAuthGuard } from '../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { REQUIRED_PERMISSIONS } from '../../../../src/modules/identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../../../../src/modules/identity-access/security/csrf.guard.js';
import { CmsSourceController } from '../../../../src/modules/cms/cms-source.controller.js';

const routes = [
  ['navigation', 'cms.navigation.read', false],
  ['replaceNavigation', 'cms.navigation.manage', true],
  ['faqs', 'cms.faq.read', false],
  ['createFaq', 'cms.faq.manage', true],
  ['reorderFaq', 'cms.faq.manage', true],
  ['updateFaq', 'cms.faq.manage', true],
  ['galleries', 'cms.gallery.read', false],
  ['createGallery', 'cms.gallery.manage', true],
  ['replaceGalleryItems', 'cms.gallery.manage', true],
] as const;

function executionContext(handlerName: string, permissions?: string[]) {
  const handler = CmsSourceController.prototype[handlerName as keyof CmsSourceController];
  return {
    getHandler: () => handler,
    getClass: () => CmsSourceController,
    switchToHttp: () => ({
      getRequest: () => (permissions === undefined ? {} : { auth: { permissions } }),
    }),
  } as never;
}

describe('CmsSourceController authorization contract', () => {
  it('requires an authenticated session and permission evaluation for every source route', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, CmsSourceController)).toEqual([
      SessionAuthGuard,
      PermissionsGuard,
    ]);
    expect(Reflect.getMetadata(PATH_METADATA, CmsSourceController)).toBe('admin/cms');
  });

  it.each(routes)('%s declares its dedicated source permission', (method, permission) => {
    expect(
      Reflect.getMetadata(REQUIRED_PERMISSIONS, CmsSourceController.prototype[method]),
    ).toEqual([permission]);
  });

  it.each(routes)(
    '%s allows the declared permission and denies unrelated permissions',
    (method, permission) => {
      const guard = new PermissionsGuard(new Reflector());
      expect(guard.canActivate(executionContext(method, [permission]))).toBe(true);
      expect(() => guard.canActivate(executionContext(method, ['cms.page.read']))).toThrow(
        ForbiddenException,
      );
    },
  );

  it.each(routes.filter(([, , mutating]) => mutating))(
    '%s enforces CSRF on source mutations',
    (method) => {
      const guards = Reflect.getMetadata(
        GUARDS_METADATA,
        CmsSourceController.prototype[method],
      ) as unknown[];
      expect(guards).toContain(CsrfGuard);
    },
  );

  it('rejects an unauthenticated source request', () => {
    const guard = new PermissionsGuard(new Reflector());
    expect(() => guard.canActivate(executionContext('navigation'))).toThrow(UnauthorizedException);
  });
});
