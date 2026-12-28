import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PermissionsGuard } from '../../../../../src/modules/identity-access/authorization/permissions.guard.js';

function createContext(auth: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => ({ auth }) }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard Owner system authority', () => {
  function guard() {
    return new PermissionsGuard({
      getAllAndOverride: vi.fn().mockReturnValue(['payment.attempt.reconcile']),
    } as never);
  }

  it('allows an authenticated Owner with MFA enabled to use system permissions', () => {
    expect(
      guard().canActivate(
        createContext({ userId: 'owner', permissions: [], isOwner: true, mfaEnabled: true }),
      ),
    ).toBe(true);
  });

  it('does not bypass permissions for an Owner without MFA', () => {
    expect(() =>
      guard().canActivate(
        createContext({ userId: 'owner', permissions: [], isOwner: true, mfaEnabled: false }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('continues to require an explicit per-user permission for non-Owner Admins', () => {
    expect(() =>
      guard().canActivate(
        createContext({ userId: 'admin', permissions: [], isOwner: false, mfaEnabled: true }),
      ),
    ).toThrow(ForbiddenException);
    expect(
      guard().canActivate(
        createContext({
          userId: 'admin',
          permissions: ['payment.attempt.reconcile'],
          isOwner: false,
          mfaEnabled: true,
        }),
      ),
    ).toBe(true);
  });
});
