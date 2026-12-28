import { afterEach, describe, expect, it } from 'vitest';
import {
  buildCheckoutContextCookie,
  checkoutContextCookieName,
  readCheckoutContextToken,
} from '../../../../src/modules/booking/checkout-context.dto.js';

const originalEnvironment = process.env.NODE_ENV;
afterEach(() => {
  if (originalEnvironment === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnvironment;
});

describe('checkout context cookie', () => {
  it('accepts one opaque 256-bit token and rejects malformed or duplicate cookies', () => {
    process.env.NODE_ENV = 'test';
    const name = checkoutContextCookieName();
    const token = Buffer.alloc(32, 17).toString('base64url');
    expect(readCheckoutContextToken(name + '=' + token)).toBe(token);
    expect(
      readCheckoutContextToken(name + '=' + token + '; ' + name + '=' + token),
    ).toBeUndefined();
    expect(readCheckoutContextToken(name + '=not-a-token')).toBeUndefined();
    expect(readCheckoutContextToken('other=' + token)).toBeUndefined();
  });

  it('uses a host-only Secure cookie in production', () => {
    process.env.NODE_ENV = 'production';
    const expiresAt = new Date(Date.now() + 60_000);
    const token = Buffer.alloc(32, 23).toString('base64url');
    const cookie = buildCheckoutContextCookie(token, expiresAt);
    expect(cookie).toContain('__Host-zc_checkout_context=' + token);
    expect(cookie).toContain('; Path=/; HttpOnly; SameSite=Lax;');
    expect(cookie).toContain('; Secure');
    expect(cookie).not.toContain('Domain=');
  });
});
