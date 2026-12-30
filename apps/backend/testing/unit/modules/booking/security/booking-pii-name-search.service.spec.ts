import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { BookingPiiNameSearchService } from '../../../../../src/modules/booking/security/booking-pii-name-search.service.js';

const variables = [
  'BOOKING_PII_SEARCH_HMAC_KEY_V1',
  'BOOKING_PII_SEARCH_HMAC_KEY_V2',
  'BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION',
] as const;
const previous = Object.fromEntries(variables.map((name) => [name, process.env[name]]));

afterEach(() => {
  for (const name of variables) {
    const value = previous[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe('BookingPiiNameSearchService', () => {
  it('normalizes names consistently before creating distinct Unicode code-point trigrams', () => {
    process.env.BOOKING_PII_SEARCH_HMAC_KEY_V1 = randomBytes(32).toString('base64');
    process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION = 'v1';
    const service = new BookingPiiNameSearchService();

    const composed = service.createNameTokens('  José   Straße  ', 'BOOKER_NAME');
    const decomposed = service.createNameTokens('JOSE\u0301 STRASSE', 'BOOKER_NAME');

    expect(service.normalizeName('  José   Straße  ')).toBe('josé strasse');
    expect(composed.tokens.map((token) => token.toString('hex'))).toEqual(
      decomposed.tokens.map((token) => token.toString('hex')),
    );
    expect(composed.gramSize).toBe(3);
    expect(composed.tokens.every((token) => token.length === 32)).toBe(true);
  });

  it('domain-separates subject purpose and key version', () => {
    process.env.BOOKING_PII_SEARCH_HMAC_KEY_V1 = randomBytes(32).toString('base64');
    process.env.BOOKING_PII_SEARCH_HMAC_KEY_V2 = randomBytes(32).toString('base64');
    process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION = 'v1';
    const service = new BookingPiiNameSearchService();

    const booker = service.createNameTokens('Nama Peserta', 'BOOKER_NAME');
    const participant = service.createNameTokens('Nama Peserta', 'PARTICIPANT_NAME');
    const v2 = service.createNameTokens('Nama Peserta', 'BOOKER_NAME', 'v2');

    expect(booker.tokens.map((token) => token.toString('hex'))).not.toEqual(
      participant.tokens.map((token) => token.toString('hex')),
    );
    expect(booker.tokens.map((token) => token.toString('hex'))).not.toEqual(
      v2.tokens.map((token) => token.toString('hex')),
    );
  });

  it('deduplicates repeated grams and rejects queries shorter than three code points', () => {
    process.env.BOOKING_PII_SEARCH_HMAC_KEY_V1 = randomBytes(32).toString('base64');
    process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION = 'v1';
    const service = new BookingPiiNameSearchService();

    const indexed = service.createNameTokens('aaaa', 'PARTICIPANT_NAME');
    expect(indexed.tokens).toHaveLength(1);
    expect(() => service.createQueryTokens('  Á ', 'PARTICIPANT_NAME')).toThrow(
      'BOOKING_PII_SEARCH_QUERY_TOO_SHORT',
    );
    expect(() => service.createQueryTokens('ab', 'PARTICIPANT_NAME')).toThrow(
      'BOOKING_PII_SEARCH_QUERY_TOO_SHORT',
    );
  });

  it('fails closed when active key configuration or key material is invalid', () => {
    const service = new BookingPiiNameSearchService();
    process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION = 'v3';
    expect(() => service.createNameTokens('Nama', 'BOOKER_NAME')).toThrow(
      'BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION',
    );

    process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION = 'v1';
    process.env.BOOKING_PII_SEARCH_HMAC_KEY_V1 = randomBytes(16).toString('base64');
    expect(() => service.createNameTokens('Nama', 'BOOKER_NAME')).toThrow('exactly 32 bytes');
  });

  it('produces no tokens for names shorter than one complete trigram', () => {
    process.env.BOOKING_PII_SEARCH_HMAC_KEY_V1 = randomBytes(32).toString('base64');
    process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION = 'v1';
    const service = new BookingPiiNameSearchService();

    expect(service.createNameTokens('李', 'PARTICIPANT_NAME').tokens).toEqual([]);
  });

  it('keeps checkout independent of the search key until search is configured', () => {
    const service = new BookingPiiNameSearchService();
    delete process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION;
    expect(service.isConfigured()).toBe(false);

    process.env.BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION = 'v1';
    delete process.env.BOOKING_PII_SEARCH_HMAC_KEY_V1;
    expect(() => service.isConfigured()).toThrow('BOOKING_PII_SEARCH_HMAC_KEY_V1 is required');

    process.env.BOOKING_PII_SEARCH_HMAC_KEY_V1 = randomBytes(32).toString('base64');
    expect(service.isConfigured()).toBe(true);
  });
});
