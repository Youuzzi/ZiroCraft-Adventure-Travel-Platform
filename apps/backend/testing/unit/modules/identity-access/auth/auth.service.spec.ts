import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../../src/modules/identity-access/auth/auth.service.js';

describe('AuthService privileged Owner MFA gate', () => {
  const prisma = { $queryRaw: vi.fn() };
  let auth: AuthService;

  beforeEach(() => {
    vi.resetAllMocks();
    auth = new AuthService(prisma as never, {} as never, {} as never);
  });

  const session = (
    overrides: Partial<{
      session_id: string;
      user_id: string;
      email: string;
      display_name: string;
      mfa_enabled: boolean;
      is_owner: boolean;
      mfa_verified_at: string | null;
      mfa_method: string | null;
    }> = {},
  ) => ({
    session_id: 'session-1',
    user_id: 'user-1',
    email: 'owner@example.test',
    display_name: 'Owner',
    mfa_enabled: false,
    is_owner: true,
    mfa_verified_at: null,
    mfa_method: null,
    ...overrides,
  });

  it('withholds every role permission from the First Owner until TOTP is enrolled and verified', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([session()])
      .mockResolvedValueOnce([{ code: 'cms.page.read' }, { code: 'cms.page.publish' }]);

    const user = await auth.authenticateSession('owner-session-token');

    expect(user.mfaEnabled).toBe(false);
    expect(user.permissions).toEqual([]);
  });

  it('restores the Owner role permissions only on an MFA-enabled full session', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        session({
          mfa_enabled: true,
          mfa_verified_at: new Date().toISOString(),
          mfa_method: 'TOTP',
        }),
      ])
      .mockResolvedValueOnce([{ code: 'cms.page.read' }, { code: 'cms.page.publish' }]);

    const user = await auth.authenticateSession('owner-session-token');

    expect(user.mfaEnabled).toBe(true);
    expect(user.permissions).toEqual(['cms.page.read', 'cms.page.publish']);
  });

  it('resolves only the permissions explicitly granted to an Admin account', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([session({ is_owner: false })])
      .mockResolvedValueOnce([{ code: 'cms.team_member.read' }]);

    const user = await auth.authenticateSession('admin-session-token');

    expect(user.permissions).toEqual(['cms.team_member.read']);
  });

  it('only treats per-user grants as effective while the account still has the system ADMIN role', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([session({ is_owner: false })])
      .mockResolvedValueOnce([{ code: 'cms.team_member.read' }]);

    await auth.authenticateSession('admin-session-token');

    const permissionQuery = prisma.$queryRaw.mock.calls[1]?.[0] as TemplateStringsArray;
    expect(Array.from(permissionQuery).join('')).toContain("role.code = 'ADMIN'");
    expect(Array.from(permissionQuery).join('')).toContain('user_grant.revoked_at IS NULL');
  });
});
