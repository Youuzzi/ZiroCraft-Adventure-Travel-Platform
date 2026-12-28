import { describe, expect, it } from 'vitest';
import {
  buildSessionCookie,
  clearSessionCookie,
  readSessionToken,
  sessionCookieName,
} from '../../../../../src/modules/identity-access/auth/session-cookie.js';

describe('admin session cookie', () => {
  const token = 'A'.repeat(43);

  it('uses an HttpOnly, host-only cookie with a bounded lifetime', () => {
    const cookie = buildSessionCookie(token, 3600, 'development');

    expect(cookie).toContain('zc_admin_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Max-Age=3600');
    expect(cookie).not.toContain('Domain=');
    expect(cookie).not.toContain('; Secure');
  });

  it('uses the __Host prefix and Secure in production', () => {
    expect(sessionCookieName('production')).toBe('__Host-zc_admin_session');
    const cookie = buildSessionCookie(token, 3600, 'production');

    expect(cookie).toContain('__Host-zc_admin_session=');
    expect(cookie).toContain('; Secure');
  });

  it('reads only the expected cookie and rejects malformed tokens', () => {
    expect(readSessionToken(`other=value; zc_admin_session=${token}`, 'development')).toBe(token);
    expect(readSessionToken('zc_admin_session=short', 'development')).toBeUndefined();
    expect(readSessionToken(`__Host-zc_admin_session=${token}`, 'production')).toBe(token);
  });

  it('clears the same cookie name and attributes', () => {
    const cookie = clearSessionCookie('production');

    expect(cookie).toContain('__Host-zc_admin_session=');
    expect(cookie).toContain('Max-Age=0');
    expect(cookie).toContain('; Secure');
  });
});
