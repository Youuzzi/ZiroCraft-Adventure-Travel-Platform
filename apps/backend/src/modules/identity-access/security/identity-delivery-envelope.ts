import { createCipheriv, randomBytes } from 'node:crypto';

export interface IdentityDeliveryEnvelope {
  version: 1;
  algorithm: 'A256GCM';
  keyId: string;
  nonce: string;
  ciphertext: string;
  tag: string;
  expiresAt: string;
}

export function sealIdentityDeliveryPayload(payload: {
  recipient: string;
  template: 'IDENTITY_INVITATION' | 'PASSWORD_RESET';
  token: string;
  expiresAt: string;
}): IdentityDeliveryEnvelope {
  const keyId = process.env.IDENTITY_DELIVERY_ACTIVE_KEY_VERSION ?? 'v1';
  if (keyId !== 'v1' && keyId !== 'v2') {
    throw new Error('IDENTITY_DELIVERY_ACTIVE_KEY_VERSION must be v1 or v2');
  }
  const encodedKey = process.env[`IDENTITY_DELIVERY_ENCRYPTION_KEY_${keyId.toUpperCase()}`];
  if (!encodedKey) throw new Error(`Identity delivery encryption key ${keyId} must be configured`);
  const key = Buffer.from(encodedKey, 'base64');
  if (key.length !== 32) {
    throw new Error('IDENTITY_DELIVERY_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
  }

  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  return {
    version: 1,
    algorithm: 'A256GCM',
    keyId,
    nonce: nonce.toString('base64url'),
    ciphertext: ciphertext.toString('base64url'),
    tag: cipher.getAuthTag().toString('base64url'),
    expiresAt: payload.expiresAt,
  };
}
