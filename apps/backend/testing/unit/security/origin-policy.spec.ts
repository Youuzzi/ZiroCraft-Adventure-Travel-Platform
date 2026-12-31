import { describe, expect, it } from 'vitest';
import {
  isAllowedMutationOrigin,
  isMidtransWebhookRequest,
  isProviderWebhookRequest,
  parseCorsOrigins,
} from '../../../src/security/origin-policy.js';

describe('isAllowedMutationOrigin', () => {
  const allowlist = ['https://admin.nunadventure.com', 'http://localhost:3000'];

  it('allows safe methods without origin headers', () => {
    expect(isAllowedMutationOrigin('GET', undefined, undefined, allowlist)).toBe(true);
    expect(isAllowedMutationOrigin('OPTIONS', undefined, undefined, allowlist)).toBe(true);
  });

  it('allows an exact configured Origin', () => {
    expect(
      isAllowedMutationOrigin('POST', 'https://admin.nunadventure.com', undefined, allowlist),
    ).toBe(true);
  });

  it('uses Referer only when Origin is absent', () => {
    expect(
      isAllowedMutationOrigin(
        'PATCH',
        undefined,
        'https://admin.nunadventure.com/settings/profile',
        allowlist,
      ),
    ).toBe(true);
  });

  it('rejects missing, null, malformed, and untrusted origins', () => {
    expect(isAllowedMutationOrigin('POST', undefined, undefined, allowlist)).toBe(false);
    expect(isAllowedMutationOrigin('POST', 'null', undefined, allowlist)).toBe(false);
    expect(isAllowedMutationOrigin('POST', undefined, 'not a url', allowlist)).toBe(false);
    expect(isAllowedMutationOrigin('DELETE', 'https://evil.example', undefined, allowlist)).toBe(
      false,
    );
  });

  it('does not fall back to Referer when a supplied Origin is invalid', () => {
    expect(
      isAllowedMutationOrigin(
        'POST',
        'https://evil.example',
        'https://admin.nunadventure.com',
        allowlist,
      ),
    ).toBe(false);
  });
});

describe('isProviderWebhookRequest', () => {
  it('exempts only exact provider POST routes', () => {
    expect(isProviderWebhookRequest('POST', '/api/v1/public/whatsapp/webhook')).toBe(true);
    expect(isProviderWebhookRequest('GET', '/api/v1/public/whatsapp/webhook')).toBe(false);
    expect(isProviderWebhookRequest('POST', '/api/v1/public/whatsapp/webhook/')).toBe(false);
    expect(isProviderWebhookRequest('POST', '/api/v1/public/whatsapp/webhook/extra')).toBe(false);
  });
});

describe('isMidtransWebhookRequest', () => {
  it('exempts only the exact provider POST route from browser Origin checks', () => {
    expect(isMidtransWebhookRequest('POST', '/api/v1/public/payments/midtrans/notifications')).toBe(
      true,
    );
    expect(isMidtransWebhookRequest('GET', '/api/v1/public/payments/midtrans/notifications')).toBe(
      false,
    );
    expect(
      isMidtransWebhookRequest('POST', '/api/v1/public/payments/midtrans/notifications/'),
    ).toBe(false);
    expect(isMidtransWebhookRequest('POST', '/api/v1/public/bookings/ABC/payment-attempts')).toBe(
      false,
    );
  });
});

describe('parseCorsOrigins', () => {
  it('parses comma-separated exact HTTP(S) origins and ignores empty entries', () => {
    expect(parseCorsOrigins(' https://admin.nunadventure.com, http://localhost:3000, ')).toEqual([
      'https://admin.nunadventure.com',
      'http://localhost:3000',
    ]);
  });

  it.each([
    'null',
    '*',
    'https://*.example.com',
    'https://admin.example.com/path',
    'https://admin.example.com?query=1',
    'https://admin.example.com#fragment',
    'https://user:password@admin.example.com',
    'ftp://admin.example.com',
    'not-an-origin',
  ])('rejects unsafe or non-origin CORS entry: %s', (entry) => {
    expect(() => parseCorsOrigins(entry)).toThrow();
  });

  it('returns an empty list when no CORS origins are configured', () => {
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins(' , , ')).toEqual([]);
  });
});
