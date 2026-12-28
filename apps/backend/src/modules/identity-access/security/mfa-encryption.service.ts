import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const SUPPORTED_VERSIONS = ['v1', 'v2'] as const;
type KeyVersion = (typeof SUPPORTED_VERSIONS)[number];
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

@Injectable()
export class MfaEncryptionService {
  encrypt(plaintext: string): string {
    const version = this.getActiveVersion();
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.getKey(version), iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return [
      version,
      iv.toString('base64url'),
      tag.toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
  }

  decrypt(encoded: string): string {
    const [version, encodedIv, encodedTag, encodedCiphertext] = encoded.split('.');
    if (
      !SUPPORTED_VERSIONS.includes(version as KeyVersion) ||
      !encodedIv ||
      !encodedTag ||
      !encodedCiphertext
    ) {
      throw new Error('Unsupported MFA ciphertext format');
    }

    const iv = Buffer.from(encodedIv, 'base64url');
    const tag = Buffer.from(encodedTag, 'base64url');
    const ciphertext = Buffer.from(encodedCiphertext, 'base64url');
    if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH || ciphertext.length === 0) {
      throw new Error('Invalid MFA ciphertext');
    }

    const decipher = createDecipheriv('aes-256-gcm', this.getKey(version as KeyVersion), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  }

  private getActiveVersion(): KeyVersion {
    const configured = process.env.MFA_ENCRYPTION_ACTIVE_KEY_VERSION ?? 'v1';
    if (!SUPPORTED_VERSIONS.includes(configured as KeyVersion)) {
      throw new Error('MFA_ENCRYPTION_ACTIVE_KEY_VERSION must be v1 or v2');
    }
    return configured as KeyVersion;
  }

  private getKey(version: KeyVersion): Buffer {
    const variable = `MFA_ENCRYPTION_KEY_${version.toUpperCase()}`;
    const encoded = process.env[variable];
    if (!encoded) {
      throw new Error(`${variable} is required for MFA operations`);
    }

    const key = Buffer.from(encoded, 'base64');
    if (key.length !== KEY_LENGTH) {
      throw new Error(`${variable} must decode to exactly 32 bytes`);
    }
    return key;
  }
}
