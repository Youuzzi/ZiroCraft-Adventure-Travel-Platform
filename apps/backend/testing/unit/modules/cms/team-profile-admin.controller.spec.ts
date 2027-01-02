import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { SessionAuthGuard } from '../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { REQUIRED_PERMISSIONS } from '../../../../src/modules/identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { StepUpGuard } from '../../../../src/modules/identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../../../../src/modules/identity-access/security/csrf.guard.js';
import { TeamMemberProfileAdminController } from '../../../../src/modules/cms/team-profile-admin.controller.js';
import { TeamMemberProfilePublicController } from '../../../../src/modules/cms/team-profile-public.controller.js';

const routes = [
  ['list', 'cms.team_member.read'],
  ['get', 'cms.team_member.read'],
  ['create', 'cms.team_member.create'],
  ['preview', 'cms.team_member.preview'],
  ['previewMedia', 'cms.team_member.preview'],
  ['updateDraft', 'cms.team_member.update'],
  ['publish', 'cms.team_member.publish'],
  ['unpublish', 'cms.team_member.publish'],
  ['archive', 'cms.team_member.archive'],
  ['reorder', 'cms.team_member.reorder'],
] as const;

function executionContext(handlerName: string, permissions?: string[]) {
  const handler =
    TeamMemberProfileAdminController.prototype[
      handlerName as keyof TeamMemberProfileAdminController
    ];
  return {
    getHandler: () => handler,
    getClass: () => TeamMemberProfileAdminController,
    switchToHttp: () => ({
      getRequest: () => (permissions === undefined ? {} : { auth: { permissions } }),
    }),
  } as never;
}

describe('TeamMemberProfileAdminController authorization contract', () => {
  it('requires session authentication and permission evaluation for every admin route', () => {
    const classGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      TeamMemberProfileAdminController,
    ) as unknown[];
    expect(classGuards).toEqual([SessionAuthGuard, PermissionsGuard]);
    expect(Reflect.getMetadata(PATH_METADATA, TeamMemberProfileAdminController)).toBe(
      'admin/team-members',
    );
  });

  it.each(routes)('%s requires only its declared permission', (method, permission) => {
    const handler = TeamMemberProfileAdminController.prototype[method];
    expect(Reflect.getMetadata(REQUIRED_PERMISSIONS, handler)).toEqual([permission]);
  });

  it.each(['create', 'updateDraft', 'publish', 'unpublish', 'archive', 'reorder'] as const)(
    '%s enforces CSRF for state-changing requests',
    (method) => {
      const guards = Reflect.getMetadata(
        GUARDS_METADATA,
        TeamMemberProfileAdminController.prototype[method],
      ) as unknown[];
      expect(guards).toContain(CsrfGuard);
    },
  );

  it.each(['publish', 'unpublish', 'archive'] as const)(
    '%s requires fresh step-up for high-impact lifecycle changes',
    (method) => {
      const handler = TeamMemberProfileAdminController.prototype[method];
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
      expect(guards).toContain(StepUpGuard);
      expect(Reflect.getMetadata('step_up_max_age_seconds', handler)).toBe(300);
    },
  );

  it('does not grant preview through the ordinary read permission', () => {
    const guard = new PermissionsGuard(new Reflector());
    expect(() => guard.canActivate(executionContext('preview', ['cms.team_member.read']))).toThrow(
      ForbiddenException,
    );
    expect(guard.canActivate(executionContext('preview', ['cms.team_member.preview']))).toBe(true);
  });

  it('rejects an unauthenticated admin request before evaluating permissions', () => {
    const guard = new PermissionsGuard(new Reflector());
    expect(() => guard.canActivate(executionContext('list'))).toThrow(UnauthorizedException);
  });

  it('keeps public directory routes free of admin session and permission guards', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, TeamMemberProfilePublicController) as
      | unknown[]
      | undefined;
    expect(guards ?? []).not.toContain(SessionAuthGuard);
    expect(guards ?? []).not.toContain(PermissionsGuard);
  });
});
