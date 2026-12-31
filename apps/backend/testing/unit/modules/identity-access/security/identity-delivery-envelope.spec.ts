import { createDecipheriv } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { sealIdentityDeliveryPayload } from '../../../../../src/modules/identity-access/security/identity-delivery-envelope.js';

const originalKey = process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1;
const originalKeyId = process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION;

afterEach(() => {
  if (originalKey === undefined) delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1;
  else process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 = originalKey;
  if (originalKeyId === undefined) delete process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION;
  else process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION = originalKeyId;
});

describe('identity delivery envelope', () => {
  it('encrypts recipient and one-time token using authenticated AES-256-GCM', () => {
    const key = Buffer.alloc(32, 7);
    process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 = key.toString('base64');
    process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION = 'v1';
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
    delete process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1;
    delete process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION;
    expect(() =>
      sealIdentityDeliveryPayload({
        recipient: 'staff@example.invalid',
        template: 'PASSWORD_RESET',
        token: 'secret',
        expiresAt: new Date().toISOString(),
      }),
    ).toThrow();
    process.env.IDENTITY_DELIVERY_ENCRYPTION_KEY_V1 = Buffer.alloc(16).toString('base64');
    process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION = 'v1';
    expect(() =>
      sealIdentityDeliveryPayload({
        recipient: 'staff@example.invalid',
        template: 'PASSWORD_RESET',
        token: 'secret',
        expiresAt: new Date().toISOString(),
      }),
    ).toThrow();
  });
});
