import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { SessionAuthGuard } from '../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { REQUIRED_PERMISSIONS } from '../../../../src/modules/identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { StepUpGuard } from '../../../../src/modules/identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../../../../src/modules/identity-access/security/csrf.guard.js';
import { SiteConfigurationAdminController } from '../../../../src/modules/cms/site-configuration-admin.controller.js';

describe('SiteConfigurationAdminController security contract', () => {
  it('requires authenticated session and permission evaluation', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, SiteConfigurationAdminController)).toEqual([
      SessionAuthGuard,
      PermissionsGuard,
    ]);
    expect(Reflect.getMetadata(PATH_METADATA, SiteConfigurationAdminController)).toBe(
      'admin/cms/site-configuration',
    );
  });

  it.each(['publish', 'unpublish'] as const)(
    '%s requires CSRF and fresh same-session MFA step-up',
    (method) => {
      const handler = SiteConfigurationAdminController.prototype[method];
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
      expect(guards).toContain(CsrfGuard);
      expect(guards).toContain(StepUpGuard);
      expect(Reflect.getMetadata('step_up_max_age_seconds', handler)).toBe(300);
      expect(Reflect.getMetadata(REQUIRED_PERMISSIONS, handler)).toEqual([
        'cms.site_configuration.manage',
      ]);
    },
  );

  it('does not require step-up for draft editing or preview reads', () => {
    for (const method of ['saveDraft', 'preview'] as const) {
      const guards = Reflect.getMetadata(
        GUARDS_METADATA,
        SiteConfigurationAdminController.prototype[method],
      ) as unknown[] | undefined;
      expect(guards ?? []).not.toContain(StepUpGuard);
    }
  });
});
