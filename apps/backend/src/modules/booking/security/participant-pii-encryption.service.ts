import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSIONS = ['v1', 'v2'] as const;
type KeyVersion = (typeof VERSIONS)[number];
export type ParticipantPiiPurpose =
  | 'NIK'
  | 'REGISTERED_ADDRESS'
  | 'HEALTH_NOTES'
  | 'WHATSAPP_RECIPIENT'
  | 'PERMIT_CODE'
  | 'BOOKER_NAME'
  | 'BOOKER_EMAIL'
  | 'BOOKER_PHONE'
  | 'PARTICIPANT_NAME'
  | 'PARTICIPANT_DATE_OF_BIRTH'
  | 'PARTICIPANT_GENDER'
  | 'EMERGENCY_CONTACT_NAME'
  | 'EMERGENCY_CONTACT_PHONE'
  | 'EMERGENCY_CONTACT_RELATIONSHIP'
  | 'PARTICIPANT_SPECIAL_NOTES';
const PURPOSES: readonly ParticipantPiiPurpose[] = [
  'NIK',
  'REGISTERED_ADDRESS',
  'HEALTH_NOTES',
  'WHATSAPP_RECIPIENT',
  'PERMIT_CODE',
  'BOOKER_NAME',
  'BOOKER_EMAIL',
  'BOOKER_PHONE',
  'PARTICIPANT_NAME',
  'PARTICIPANT_DATE_OF_BIRTH',
  'PARTICIPANT_GENDER',
  'EMERGENCY_CONTACT_NAME',
  'EMERGENCY_CONTACT_PHONE',
  'EMERGENCY_CONTACT_RELATIONSHIP',
  'PARTICIPANT_SPECIAL_NOTES',
];
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

@Injectable()
export class ParticipantPiiEncryptionService {
  encrypt(plaintext: string, purpose: ParticipantPiiPurpose): string {
    this.assertPurpose(purpose);
    if (typeof plaintext !== 'string' || plaintext.length === 0)
      throw new Error('Participant PII plaintext must not be empty');
    const version = this.activeVersion();
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.key(version), iv);
    cipher.setAAD(Buffer.from(`participant-pii:${version}:${purpose}`, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return [
      version,
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
  }

  decrypt(encoded: string, purpose: ParticipantPiiPurpose): string {
    this.assertPurpose(purpose);
    if (typeof encoded !== 'string' || encoded.length > 1_000_000)
      throw new Error('Invalid participant PII ciphertext');
    const parts = encoded.split('.');
    if (parts.length !== 4) throw new Error('Unsupported participant PII ciphertext format');
    const [version, encodedIv, encodedTag, encodedCiphertext] = parts;
    if (
      !VERSIONS.includes(version as KeyVersion) ||
      !encodedIv ||
      !encodedTag ||
      !encodedCiphertext
    )
      throw new Error('Unsupported participant PII ciphertext format');
    const iv = Buffer.from(encodedIv, 'base64url');
    const tag = Buffer.from(encodedTag, 'base64url');
    const ciphertext = Buffer.from(encodedCiphertext, 'base64url');
    if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH || ciphertext.length === 0)
      throw new Error('Invalid participant PII ciphertext');
    const keyVersion = version as KeyVersion;
    const decipher = createDecipheriv('aes-256-gcm', this.key(keyVersion), iv);
    decipher.setAAD(Buffer.from(`participant-pii:${keyVersion}:${purpose}`, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  }

  private assertPurpose(purpose: ParticipantPiiPurpose): void {
    if (!PURPOSES.includes(purpose)) throw new Error('Unsupported participant PII purpose');
  }

  private activeVersion(): KeyVersion {
    const configured = process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION ?? 'v1';
    if (!VERSIONS.includes(configured as KeyVersion))
      throw new Error('PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION must be v1 or v2');
    return configured as KeyVersion;
  }

  private key(version: KeyVersion): Buffer {
    const variable = `PARTICIPANT_PII_ENCRYPTION_KEY_${version.toUpperCase()}`;
    const encoded = process.env[variable];
    if (!encoded) throw new Error(`${variable} is required for participant PII operations`);
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== KEY_LENGTH) throw new Error(`${variable} must decode to exactly 32 bytes`);
    return key;
  }
}
