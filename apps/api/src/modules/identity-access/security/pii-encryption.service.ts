import { Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const SUPPORTED_VERSIONS = ['v1', 'v2'] as const;
type KeyVersion = (typeof SUPPORTED_VERSIONS)[number];
export type ParticipantPiiField = 'NIK' | 'REGISTERED_ADDRESS' | 'HEALTH_NOTES';

const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

@Injectable()
export class PiiEncryptionService implements OnModuleInit {
  onModuleInit(): void {
    if (process.env.NODE_ENV === 'production') {
      const activeVersion = this.getActiveVersion();
      this.getKey(activeVersion);
    }
  }

  encrypt(plaintext: string, participantId: string, field: ParticipantPiiField): Buffer {
    if (!plaintext || !participantId || participantId.length > 128) {
      throw new Error('Participant PII encryption input is invalid');
    }

    const version = this.getActiveVersion();
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.getKey(version), iv);
    cipher.setAAD(this.additionalAuthenticatedData(participantId, field));
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const envelope = [
      version,
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
    return Buffer.from(envelope, 'utf8');
  }

  decrypt(envelope: Buffer | Uint8Array, participantId: string, field: ParticipantPiiField): string {
    if (!participantId || participantId.length > 128) {
      throw new Error('Participant PII decryption context is invalid');
    }

    const [version, encodedIv, encodedTag, encodedCiphertext, ...extra] =
      Buffer.from(envelope).toString('utf8').split('.');
    if (
      extra.length > 0 ||
      !SUPPORTED_VERSIONS.includes(version as KeyVersion) ||
      !encodedIv ||
      !encodedTag ||
      !encodedCiphertext ||
      !/^[A-Za-z0-9_-]+$/.test(encodedIv) ||
      !/^[A-Za-z0-9_-]+$/.test(encodedTag) ||
      !/^[A-Za-z0-9_-]+$/.test(encodedCiphertext)
    ) {
      throw new Error('Unsupported participant PII ciphertext format');
    }

    const iv = Buffer.from(encodedIv, 'base64url');
    const tag = Buffer.from(encodedTag, 'base64url');
    const ciphertext = Buffer.from(encodedCiphertext, 'base64url');
    if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH || ciphertext.length === 0) {
      throw new Error('Invalid participant PII ciphertext');
    }

    try {
      const decipher = createDecipheriv('aes-256-gcm', this.getKey(version as KeyVersion), iv);
      decipher.setAAD(this.additionalAuthenticatedData(participantId, field));
      decipher.setAuthTag(tag);
      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new Error('Participant PII authentication failed');
    }
  }

  private getActiveVersion(): KeyVersion {
    const configured = process.env.PARTICIPANT_PII_ACTIVE_KEY_VERSION ?? 'v1';
    if (!SUPPORTED_VERSIONS.includes(configured as KeyVersion)) {
      throw new Error('PARTICIPANT_PII_ACTIVE_KEY_VERSION must be v1 or v2');
    }
    return configured as KeyVersion;
  }

  private getKey(version: KeyVersion): Buffer {
    const variable = 'PARTICIPANT_PII_ENCRYPTION_KEY_' + version.toUpperCase();
    const encoded = process.env[variable];
    if (!encoded) {
      throw new Error(variable + ' is required for participant PII operations');
    }

    const key = Buffer.from(encoded, 'base64');
    if (key.length !== KEY_LENGTH || key.toString('base64') !== encoded) {
      throw new Error(variable + ' must be a canonical Base64-encoded 32-byte key');
    }
    return key;
  }

  private additionalAuthenticatedData(participantId: string, field: ParticipantPiiField): Buffer {
    return Buffer.from(
      'nun-adventure:booking-participant:' + participantId + ':' + field + ':v1',
      'utf8',
    );
  }
}
