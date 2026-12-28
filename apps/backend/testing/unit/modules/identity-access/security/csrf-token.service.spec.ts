import { afterEach, describe, expect, it } from 'vitest';
import { CsrfTokenService } from '../../../../../src/modules/identity-access/security/csrf-token.service.js';

const originalKey = process.env.CSRF_HMAC_KEY;

afterEach(() => {
  if (originalKey === undefined) delete process.env.CSRF_HMAC_KEY;
  else process.env.CSRF_HMAC_KEY = originalKey;
});

describe('session-bound CSRF token service', () => {
  it('binds the synchronizer token to the active session cookie secret', () => {
    process.env.CSRF_HMAC_KEY = Buffer.alloc(32, 41).toString('base64');
    const service = new CsrfTokenService();
    const firstSession = 'A'.repeat(43);
    const secondSession = 'B'.repeat(43);
    const token = service.create(firstSession);

    expect(service.verify(firstSession, token)).toBe(true);
    expect(service.verify(secondSession, token)).toBe(false);
    expect(service.verify(firstSession, undefined)).toBe(false);
    expect(service.verify(firstSession, 'short')).toBe(false);
  });

  it('fails closed when the installation key is missing or malformed', () => {
    delete process.env.CSRF_HMAC_KEY;
    const service = new CsrfTokenService();
    expect(() => service.assertConfigured()).toThrow();
    process.env.CSRF_HMAC_KEY = Buffer.alloc(16).toString('base64');
    expect(() => service.assertConfigured()).toThrow();
  });
});

describe('public capability CSRF binding', () => {
  it('binds a token to both the capability cookie name and secret', () => {
    process.env.CSRF_HMAC_KEY = Buffer.alloc(32, 53).toString('base64');
    const service = new CsrfTokenService();
    const cookieName = '__Host-zc_checkout_context';
    const cookieSecret = Buffer.alloc(32, 19).toString('base64url');
    const token = service.createForCookie(cookieName, cookieSecret);

    expect(service.verifyForCookie(cookieName, cookieSecret, token)).toBe(true);
    expect(service.verifyForCookie('zc_checkout_context', cookieSecret, token)).toBe(false);
    expect(
      service.verifyForCookie(cookieName, Buffer.alloc(32, 20).toString('base64url'), token),
    ).toBe(false);
    expect(service.verifyForCookie(cookieName, cookieSecret, undefined)).toBe(false);
  });
});
