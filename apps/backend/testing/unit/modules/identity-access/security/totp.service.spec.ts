import { describe, expect, it } from 'vitest';
import { TotpService } from '../../../../../src/modules/identity-access/security/totp.service.js';

describe('TotpService', () => {
  const totp = new TotpService();

  it('verifies the RFC 6238 SHA-1 six-digit test vector', () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    expect(totp.matchCounter(secret, '287082', 59_000)).toBe(1);
    expect(totp.matchCounter(secret, '287083', 59_000)).toBeNull();
  });

  it('accepts only six numeric digits', () => {
    const secret = totp.generateSecret();
    expect(totp.matchCounter(secret, '12345')).toBeNull();
    expect(totp.matchCounter(secret, '12345a')).toBeNull();
  });

  it('generates an otpauth URI with issuer and account label', () => {
    const secret = totp.generateSecret();
    const uri = totp.buildOtpAuthUri(secret, 'admin@example.com');

    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('issuer=ZiroCraft+Admin');
    expect(uri).toContain('secret=');
  });
});
