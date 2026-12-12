import { createDecipheriv } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { sealIdentityDeliveryPayload } from './identity-delivery-envelope.js';

const originalKey = process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY;
const originalKeyId = process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_ID;

afterEach(() => {
  if (originalKey === undefined) delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY;
  else process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY = originalKey;
  if (originalKeyId === undefined) delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_ID;
  else process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_ID = originalKeyId;
});

describe('identity delivery envelope', () => {
  it('encrypts recipient and one-time token using authenticated AES-256-GCM', () => {
    const key = Buffer.alloc(32, 7);
    process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY = key.toString('base64');
    process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_ID = 'test-key-v1';
    const secret = 'one-time-secret-token-value';
    const expiresAt = new Date('2026-12-13T00:00:00.000Z').toISOString();

    const envelope = sealIdentityDeliveryPayload({
      recipient: 'staff@example.invalid',
      template: 'IDENTITY_INVITATION',
      token: secret,
      expiresAt,
    });

    expect(JSON.stringify(envelope)).not.toContain(secret);
    expect(envelope.algorithm).toBe('A256GCM');
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.nonce, 'base64url'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64url'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');

    expect(JSON.parse(plaintext)).toEqual({
      recipient: 'staff@example.invalid',
      template: 'IDENTITY_INVITATION',
      token: secret,
      expiresAt,
    });
  });

  it('fails closed when the encryption key is absent or malformed', () => {
    delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY;
    delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_ID;
    expect(() => sealIdentityDeliveryPayload({
      recipient: 'staff@example.invalid',
      template: 'PASSWORD_RESET',
      token: 'secret',
      expiresAt: new Date().toISOString(),
    })).toThrow();
    process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY = Buffer.alloc(16).toString('base64');
    process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_ID = 'bad-key';
    expect(() => sealIdentityDeliveryPayload({
      recipient: 'staff@example.invalid',
      template: 'PASSWORD_RESET',
      token: 'secret',
      expiresAt: new Date().toISOString(),
    })).toThrow();
  });
});
