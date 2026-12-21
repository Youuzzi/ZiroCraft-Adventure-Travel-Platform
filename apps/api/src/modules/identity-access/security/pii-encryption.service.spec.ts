import { afterEach, describe, expect, it } from 'vitest';
import { PiiEncryptionService } from './pii-encryption.service.js';

const ENVIRONMENT_KEYS = [
  'NODE_ENV',
  'PARTICIPANT_PII_ACTIVE_KEY_VERSION',
  'PARTICIPANT_PII_ENCRYPTION_KEY_V1',
  'PARTICIPANT_PII_ENCRYPTION_KEY_V2',
] as const;
const originalEnvironment = Object.fromEntries(
  ENVIRONMENT_KEYS.map(key => [key, process.env[key]]),
) as Record<(typeof ENVIRONMENT_KEYS)[number], string | undefined>;

function configureKey(version: 'v1' | 'v2', fill: number): void {
  process.env['PARTICIPANT_PII_ENCRYPTION_KEY_' + version.toUpperCase()] =
    Buffer.alloc(32, fill).toString('base64');
}

describe('PiiEncryptionService', () => {
  afterEach(() => {
    for (const key of ENVIRONMENT_KEYS) {
      const value = originalEnvironment[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('encrypts participant PII using an authenticated, field-bound envelope', () => {
    process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION = 'v1';
    configureKey('v1', 11);
    const service = new PiiEncryptionService();
    const participantId = '11111111-1111-4111-8111-111111111111';
    const plaintext = '3174010101010001';
    const ciphertext = service.encrypt(plaintext, participantId, 'NIK');

    expect(Buffer.isBuffer(ciphertext)).toBe(true);
    expect(ciphertext.toString('utf8')).toMatch(/^v1\./);
    expect(ciphertext.toString('utf8')).not.toContain(plaintext);
    expect(service.decrypt(ciphertext, participantId, 'NIK')).toBe(plaintext);
  });

  it('writes with the active key version while retaining reads for the prior version', () => {
    const participantId = '22222222-2222-4222-8222-222222222222';
    process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION = 'v1';
    configureKey('v1', 21);
    const service = new PiiEncryptionService();
    const oldCiphertext = service.encrypt('Alamat lama', participantId, 'REGISTERED_ADDRESS');

    process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION = 'v2';
    configureKey('v2', 22);
    const newCiphertext = service.encrypt('Catatan kesehatan', participantId, 'HEALTH_NOTES');

    expect(newCiphertext.toString('utf8')).toMatch(/^v2\./);
    expect(service.decrypt(oldCiphertext, participantId, 'REGISTERED_ADDRESS')).toBe('Alamat lama');
    expect(service.decrypt(newCiphertext, participantId, 'HEALTH_NOTES')).toBe('Catatan kesehatan');
  });

  it('rejects ciphertext moved to another participant or field', () => {
    process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION = 'v1';
    configureKey('v1', 31);
    const service = new PiiEncryptionService();
    const participantId = '33333333-3333-4333-8333-333333333333';
    const ciphertext = service.encrypt('3174010101010001', participantId, 'NIK');

    expect(() => service.decrypt(ciphertext, '44444444-4444-4444-8444-444444444444', 'NIK'))
      .toThrow('Participant PII authentication failed');
    expect(() => service.decrypt(ciphertext, participantId, 'REGISTERED_ADDRESS'))
      .toThrow('Participant PII authentication failed');
  });

  it('rejects tampered ciphertext and malformed envelopes', () => {
    process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION = 'v1';
    configureKey('v1', 41);
    const service = new PiiEncryptionService();
    const participantId = '55555555-5555-4555-8555-555555555555';
    const ciphertext = service.encrypt('3174010101010001', participantId, 'NIK');
    const parts = ciphertext.toString('utf8').split('.');
    const tag = Buffer.from(parts[2]!, 'base64url');
    tag[0] = tag[0]! ^ 1;
    parts[2] = tag.toString('base64url');

    expect(() => service.decrypt(Buffer.from(parts.join('.')), participantId, 'NIK'))
      .toThrow('Participant PII authentication failed');
    expect(() => service.decrypt(Buffer.from('invalid-envelope'), participantId, 'NIK'))
      .toThrow('Unsupported participant PII ciphertext format');
  });

  it('fails closed when a key is missing or invalid', () => {
    process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION = 'v1';
    delete process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1;
    const service = new PiiEncryptionService();

    expect(() => service.encrypt('3174010101010001', '66666666-6666-4666-8666-666666666666', 'NIK'))
      .toThrow('PARTICIPANT_PII_ENCRYPTION_KEY_V1 is required');

    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = Buffer.alloc(16, 1).toString('base64');
    expect(() => service.encrypt('3174010101010001', '66666666-6666-4666-8666-666666666666', 'NIK'))
      .toThrow('canonical Base64-encoded 32-byte key');
  });

  it('requires an active PII key during production module initialization', () => {
    process.env.NODE_ENV = 'production';
    process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION = 'v1';
    delete process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1;

    expect(() => new PiiEncryptionService().onModuleInit())
      .toThrow('PARTICIPANT_PII_ENCRYPTION_KEY_V1 is required');
  });
});
