import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { ParticipantPiiEncryptionService } from '../../../../../src/modules/booking/security/participant-pii-encryption.service.js';

const names = [
  'PARTICIPANT_PII_ENCRYPTION_KEY_V1',
  'PARTICIPANT_PII_ENCRYPTION_KEY_V2',
  'PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION',
] as const;
const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
afterEach(() => {
  for (const name of names) {
    const value = previous[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe('ParticipantPiiEncryptionService', () => {
  it('encrypts with AES-GCM and binds ciphertext to its field purpose', () => {
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    const service = new ParticipantPiiEncryptionService();
    const cipher = service.encrypt('identity-value', 'NIK');
    expect(cipher).toMatch(/^v1\./);
    expect(cipher).not.toContain('identity-value');
    expect(service.decrypt(cipher, 'NIK')).toBe('identity-value');
    expect(() => service.decrypt(cipher, 'REGISTERED_ADDRESS')).toThrow();
    const permitCipher = service.encrypt('IZIN-123', 'PERMIT_CODE');
    expect(service.decrypt(permitCipher, 'PERMIT_CODE')).toBe('IZIN-123');
    expect(() => service.decrypt(permitCipher, 'NIK')).toThrow();
    const phoneCipher = service.encrypt('+6281234567890', 'WHATSAPP_RECIPIENT');
    expect(service.decrypt(phoneCipher, 'WHATSAPP_RECIPIENT')).toBe('+6281234567890');
    expect(() => service.decrypt(phoneCipher, 'NIK')).toThrow();
  });

  it('supports purpose-bound encryption for Booker and participant PII without changing legacy purposes', () => {
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    const service = new ParticipantPiiEncryptionService();
    const cases = [
      ['booker-name', 'BOOKER_NAME'],
      ['booker@example.test', 'BOOKER_EMAIL'],
      ['+6281234567890', 'BOOKER_PHONE'],
      ['participant-name', 'PARTICIPANT_NAME'],
      ['1990-01-02', 'PARTICIPANT_DATE_OF_BIRTH'],
      ['FEMALE', 'PARTICIPANT_GENDER'],
      ['emergency-contact-name', 'EMERGENCY_CONTACT_NAME'],
      ['+6281234567891', 'EMERGENCY_CONTACT_PHONE'],
      ['parent', 'EMERGENCY_CONTACT_RELATIONSHIP'],
      ['operational note', 'PARTICIPANT_SPECIAL_NOTES'],
    ] as const;

    for (const [plaintext, purpose] of cases) {
      const ciphertext = service.encrypt(plaintext, purpose);
      expect(ciphertext).not.toContain(plaintext);
      expect(service.decrypt(ciphertext, purpose)).toBe(plaintext);
      const otherPurpose = cases.find((candidate) => candidate[1] !== purpose)![1];
      expect(() => service.decrypt(ciphertext, otherPurpose)).toThrow();
    }

    const legacyCiphertext = service.encrypt('legacy-address', 'REGISTERED_ADDRESS');
    expect(service.decrypt(legacyCiphertext, 'REGISTERED_ADDRESS')).toBe('legacy-address');
  });

  it('reads v1 and v2 envelopes while writing with the active version', () => {
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V2 = randomBytes(32).toString('base64');
    process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    const service = new ParticipantPiiEncryptionService();
    const legacy = service.encrypt('old value', 'REGISTERED_ADDRESS');
    process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION = 'v2';
    const current = service.encrypt('new value', 'HEALTH_NOTES');
    expect(current).toMatch(/^v2\./);
    expect(service.decrypt(legacy, 'REGISTERED_ADDRESS')).toBe('old value');
    expect(service.decrypt(current, 'HEALTH_NOTES')).toBe('new value');
  });

  it('rejects tampering, malformed envelopes, empty values, and invalid key sizes', () => {
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(16).toString('base64');
    const service = new ParticipantPiiEncryptionService();
    expect(() => service.encrypt('x', 'NIK')).toThrow('exactly 32 bytes');
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    expect(() => service.encrypt('', 'NIK')).toThrow();
    const parts = service.encrypt('x', 'NIK').split('.');
    parts[3] = `${parts[3]}A`;
    expect(() => service.decrypt(parts.join('.'), 'NIK')).toThrow();
    expect(() => service.decrypt('v3.invalid.invalid.invalid', 'NIK')).toThrow();
  });
});
