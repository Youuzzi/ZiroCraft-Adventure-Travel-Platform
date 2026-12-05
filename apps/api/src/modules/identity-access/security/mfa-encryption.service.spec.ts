import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { MfaEncryptionService } from './mfa-encryption.service.js';

const previousKey = process.env.MFA_ENCRYPTION_KEY_V1;

afterEach(() => {
  if (previousKey === undefined) {
    delete process.env.MFA_ENCRYPTION_KEY_V1;
  } else {
    process.env.MFA_ENCRYPTION_KEY_V1 = previousKey;
  }
});

describe('MfaEncryptionService', () => {
  it('encrypts and decrypts a TOTP secret using authenticated encryption', () => {
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    const encryption = new MfaEncryptionService();
    const plaintext = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

    const ciphertext = encryption.encrypt(plaintext);

    expect(ciphertext).not.toContain(plaintext);
    expect(encryption.decrypt(ciphertext)).toBe(plaintext);
  });

  it('rejects modified ciphertext', () => {
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    const encryption = new MfaEncryptionService();
    const ciphertext = encryption.encrypt('totp-secret');
    const parts = ciphertext.split('.');
    parts[3] = `${parts[3]}A`;

    expect(() => encryption.decrypt(parts.join('.'))).toThrow();
  });

  it('requires a 32-byte encryption key', () => {
    process.env.MFA_ENCRYPTION_KEY_V1 = randomBytes(16).toString('base64');
    const encryption = new MfaEncryptionService();

    expect(() => encryption.encrypt('secret')).toThrow('exactly 32 bytes');
  });
});
