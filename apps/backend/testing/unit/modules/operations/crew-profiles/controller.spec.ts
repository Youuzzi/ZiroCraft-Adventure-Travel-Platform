import { GUARDS_METADATA, HEADERS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { SessionAuthGuard } from '../../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { REQUIRED_PERMISSIONS } from '../../../../../src/modules/identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { CrewProfilesController } from '../../../../../src/modules/operations/crew-profiles/crew-profiles.controller.js';

describe('CrewProfilesController private contact security contract', () => {
  it('requires authenticated session and permission evaluation', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, CrewProfilesController)).toEqual([
      SessionAuthGuard,
      PermissionsGuard,
    ]);
  });

  it('requires the dedicated PII permission and disables response caching', () => {
    const handler = CrewProfilesController.prototype.privateContact;
    expect(Reflect.getMetadata(REQUIRED_PERMISSIONS, handler)).toEqual(['crew.pii.read']);
    expect(Reflect.getMetadata(HEADERS_METADATA, handler)).toContainEqual({
      name: 'Cache-Control',
      value: 'no-store',
    });
  });
});
