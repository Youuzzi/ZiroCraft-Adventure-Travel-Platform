import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { MfaEncryptionService } from '../../../../../src/modules/identity-access/security/mfa-encryption.service.js';

const previousKey = process.env.MFA_ENCRYPTION_KEY_V1;
const previousKeyV2 = process.env.MFA_ENCRYPTION_KEY_V2;
const previousActiveVersion = process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION;

afterEach(() => {
  if (previousKey === undefined) delete process.env.MFA_ENCRYPTION_KEY_V1;
  else process.env.MFA_ENCRYPTION_KEY_V1 = previousKey;
  if (previousKeyV2 === undefined) delete process.env.MFA_ENCRYPTION_KEY_V2;
  else process.env.MFA_ENCRYPTION_KEY_V2 = previousKeyV2;
  if (previousActiveVersion === undefined) delete process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION;
  else process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION = previousActiveVersion;
});

describe('MfaEncryptionService', () => {
  it('encrypts and decrypts a TOTP secret using authenticated encryption', () => {
    process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    const encryption = new MfaEncryptionService();
    const plaintext = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

    const ciphertext = encryption.encrypt(plaintext);

    expect(ciphertext).not.toContain(plaintext);
    expect(encryption.decrypt(ciphertext)).toBe(plaintext);
  });

  it('rejects modified ciphertext', () => {
    process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    const encryption = new MfaEncryptionService();
    const ciphertext = encryption.encrypt('totp-secret');
    const parts = ciphertext.split('.');
    parts[3] = `${parts[3]}A`;

    expect(() => encryption.decrypt(parts.join('.'))).toThrow();
  });

  it('requires a 32-byte encryption key', () => {
    process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(16).toString('base64');
    const encryption = new MfaEncryptionService();

    expect(() => encryption.encrypt('secret')).toThrow('exactly 32 bytes');
  });

  it('decrypts v1 data after switching the active writer to v2', () => {
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    process.env.MFA_ENCRYPTION_KEY_V2 = randomBytes(32).toString('base64');
    process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    const encryption = new MfaEncryptionService();
    const v1Ciphertext = encryption.encrypt('legacy-secret');

    process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION = 'v2';
    const v2Ciphertext = encryption.encrypt('new-secret');

    expect(v1Ciphertext.startsWith('v1.')).toBe(true);
    expect(v2Ciphertext.startsWith('v2.')).toBe(true);
    expect(encryption.decrypt(v1Ciphertext)).toBe('legacy-secret');
    expect(encryption.decrypt(v2Ciphertext)).toBe('new-secret');
  });
});
