import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 'v1';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

@Injectable()
export class MfaEncryptionService {
  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.getKey(), iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return [
      VERSION,
      iv.toString('base64url'),
      tag.toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
  }

  decrypt(encoded: string): string {
    const [version, encodedIv, encodedTag, encodedCiphertext] = encoded.split('.');
    if (
      version !== VERSION ||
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

    const decipher = createDecipheriv('aes-256-gcm', this.getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  }

  private getKey(): Buffer {
    const encoded = process.env.MFA_ENCRYPTION_KEY_V1;
    if (!encoded) {
      throw new Error('MFA_ENCRYPTION_KEY_V1 is required for MFA operations');
    }

    const key = Buffer.from(encoded, 'base64');
    if (key.length !== KEY_LENGTH) {
      throw new Error('MFA_ENCRYPTION_KEY_V1 must decode to exactly 32 bytes');
    }
    return key;
  }
}
