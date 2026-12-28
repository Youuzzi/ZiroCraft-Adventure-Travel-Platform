import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { ParticipantPiiEncryptionService } from '../../../../src/modules/booking/security/participant-pii-encryption.service.js';
import { WhatsAppRecipientProtectionService } from '../../../../src/modules/whatsapp/whatsapp-recipient-protection.service.js';

const names = [
  'PARTICIPANT_PII_ENCRYPTION_KEY_V1',
  'PARTICIPANT_PII_ENCRYPTION_KEY_V2',
  'PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION',
  'WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY',
] as const;
const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
afterEach(() => {
  for (const name of names) {
    const value = previous[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe('WhatsAppRecipientProtectionService', () => {
  it('encrypts recipient values and produces a stable keyed lookup hash and masked display', () => {
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    process.env.WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY = randomBytes(32).toString('base64');
    const service = new WhatsAppRecipientProtectionService(new ParticipantPiiEncryptionService());
    const first = service.protect('+6281234567890');
    const second = service.protect('+6281234567890');
    expect(first.ciphertext).not.toContain('+6281234567890');
    expect(first.lookupHash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.lookupHash).toBe(second.lookupHash);
    expect(first.masked).toBe('+62*********90');
    expect(service.reveal(first.ciphertext)).toBe('+6281234567890');
  });

  it('rejects invalid recipients and fails closed when the lookup key is missing or invalid', () => {
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    const service = new WhatsAppRecipientProtectionService(new ParticipantPiiEncryptionService());
    expect(() => service.protect('081234567890')).toThrow('valid E.164');
    expect(() => service.protect('+6281234567890')).toThrow('is required');
    process.env.WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY = randomBytes(16).toString('base64');
    expect(() => service.protect('+6281234567890')).toThrow('exactly 32 bytes');
  });

  it('uses a purpose-bound envelope that cannot be decrypted as another PII field', () => {
    process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
    process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
    process.env.WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY = randomBytes(32).toString('base64');
    const pii = new ParticipantPiiEncryptionService();
    const service = new WhatsAppRecipientProtectionService(pii);
    const protectedRecipient = service.protect('+6281234567890');
    expect(() => pii.decrypt(protectedRecipient.ciphertext, 'NIK')).toThrow();
  });
});
