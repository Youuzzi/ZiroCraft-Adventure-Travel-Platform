import { describe, expect, it, vi } from 'vitest';
import { StepUpGuard } from '../../../../../src/modules/identity-access/authorization/step-up.guard.js';

function executionContext(auth: Record<string, unknown>) {
  return {
    getHandler: vi.fn(),
    getClass: vi.fn(),
    switchToHttp: () => ({ getRequest: () => ({ auth }) }),
  } as never;
}

describe('StepUpGuard', () => {
  it('accepts a recent TOTP verification', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(300) };
    const guard = new StepUpGuard(reflector as never);
    const context = executionContext({
      mfaEnabled: true,
      mfaMethod: 'TOTP',
      mfaVerifiedAt: new Date().toISOString(),
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects a recovery-code login as a step-up proof', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(300) };
    const guard = new StepUpGuard(reflector as never);
    const context = executionContext({
      mfaEnabled: true,
      mfaMethod: 'RECOVERY_CODE',
      mfaVerifiedAt: new Date().toISOString(),
    });

    expect(() => guard.canActivate(context)).toThrow();
  });

  it('rejects stale TOTP verification', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(300) };
    const guard = new StepUpGuard(reflector as never);
    const context = executionContext({
      mfaEnabled: true,
      mfaMethod: 'TOTP',
      mfaVerifiedAt: new Date(Date.now() - 301_000).toISOString(),
    });

    expect(() => guard.canActivate(context)).toThrow();
  });
});
