import { Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';

export type BookingPiiNamePurpose = 'BOOKER_NAME' | 'PARTICIPANT_NAME';
export type BookingPiiSearchKeyVersion = 'v1' | 'v2';

const KEY_VERSIONS: readonly BookingPiiSearchKeyVersion[] = ['v1', 'v2'];
const GRAM_SIZE = 3;
const KEY_LENGTH = 32;
const MAX_NAME_CODE_POINTS = 180;
const APPLICATION_ID = 'NUN_ADVENTURE';

export type BookingPiiNameTokens = {
  keyVersion: BookingPiiSearchKeyVersion;
  gramSize: typeof GRAM_SIZE;
  tokens: Buffer[];
};

@Injectable()
export class BookingPiiNameSearchService {
  normalizeName(value: string): string {
    if (typeof value !== 'string') {
      throw new Error('BOOKING_PII_SEARCH_NAME_INVALID');
    }

    return value
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\u00df/gu, 'ss')
      .replace(/\u03c2/gu, '\u03c3')
      .replace(/\p{White_Space}+/gu, ' ')
      .trim();
  }

  createNameTokens(
    value: string,
    purpose: BookingPiiNamePurpose,
    keyVersion = this.activeKeyVersion(),
  ): BookingPiiNameTokens {
    this.assertPurpose(purpose);
    this.assertKeyVersion(keyVersion);
    const normalized = this.normalizeName(value);
    const codePoints = Array.from(normalized);
    if (codePoints.length > MAX_NAME_CODE_POINTS) {
      throw new Error('BOOKING_PII_SEARCH_NAME_TOO_LONG');
    }

    const grams = new Set<string>();
    for (let index = 0; index <= codePoints.length - GRAM_SIZE; index += 1) {
      grams.add(codePoints.slice(index, index + GRAM_SIZE).join(''));
    }

    const key = this.key(keyVersion);
    const tokens = [...grams]
      .sort()
      .map((gram) => this.hashGram(key, keyVersion, purpose, gram));

    return { keyVersion, gramSize: GRAM_SIZE, tokens };
  }

  createQueryTokens(
    query: string,
    purpose: BookingPiiNamePurpose,
    keyVersion = this.activeKeyVersion(),
  ): BookingPiiNameTokens & { normalizedQuery: string } {
    const normalizedQuery = this.normalizeName(query);
    if (Array.from(normalizedQuery).length < GRAM_SIZE) {
      throw new Error('BOOKING_PII_SEARCH_QUERY_TOO_SHORT');
    }
    const result = this.createNameTokens(normalizedQuery, purpose, keyVersion);
    return { ...result, normalizedQuery };
  }

  isConfigured(): boolean {
    if (!process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION) return false;
    const version = this.activeKeyVersion();
    this.key(version);
    return true;
  }

  activeKeyVersion(): BookingPiiSearchKeyVersion {
    const configured = process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION;
    if (
      !configured ||
      !KEY_VERSIONS.includes(configured as BookingPiiSearchKeyVersion)
    ) {
      throw new Error('BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION must be v1 or v2');
    }
    return configured as BookingPiiSearchKeyVersion;
  }

  private hashGram(
    key: Buffer,
    keyVersion: BookingPiiSearchKeyVersion,
    purpose: BookingPiiNamePurpose,
    gram: string,
  ): Buffer {
    const input = [
      'booking-pii-name-search',
      APPLICATION_ID,
      keyVersion,
      purpose,
      String(GRAM_SIZE),
      gram,
    ].join('\u0000');
    return createHmac('sha256', key).update(input, 'utf8').digest();
  }

  private key(version: BookingPiiSearchKeyVersion): Buffer {
    const variable = `BOOKING_PII_SEARCH_HMAC_KEY_${version.toUpperCase()}`;
    const encoded = process.env[variable];
    if (!encoded) throw new Error(`${variable} is required for Booking name search`);
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== KEY_LENGTH) {
      throw new Error(`${variable} must decode to exactly 32 bytes`);
    }
    return key;
  }

  private assertKeyVersion(value: string): asserts value is BookingPiiSearchKeyVersion {
    if (!KEY_VERSIONS.includes(value as BookingPiiSearchKeyVersion)) {
      throw new Error('BOOKING_PII_SEARCH_KEY_VERSION_INVALID');
    }
  }

  private assertPurpose(value: string): asserts value is BookingPiiNamePurpose {
    if (value !== 'BOOKER_NAME' && value !== 'PARTICIPANT_NAME') {
      throw new Error('BOOKING_PII_SEARCH_PURPOSE_INVALID');
    }
  }
}
