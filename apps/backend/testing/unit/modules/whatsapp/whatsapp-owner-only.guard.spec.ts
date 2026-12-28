import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { OwnerOnlyGuard } from '../../../../src/modules/whatsapp/whatsapp-owner-only.guard.js';
describe('OwnerOnlyGuard', () => {
  const context = (auth: unknown) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ auth }) }) }) as never;
  it('allows only an MFA-authenticated Owner', () => {
    const guard = new OwnerOnlyGuard();
    expect(guard.canActivate(context({ isOwner: true, mfaEnabled: true }))).toBe(true);
    expect(() => guard.canActivate(context({ isOwner: true, mfaEnabled: false }))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(context({ isOwner: false, mfaEnabled: true }))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(context(undefined))).toThrow(ForbiddenException);
  });
});
