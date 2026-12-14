import { describe, expect, it } from 'vitest';
import { isAllowedMutationOrigin } from './origin-policy.js';

describe('isAllowedMutationOrigin', () => {
  const allowlist = ['https://admin.nunadventure.com', 'http://localhost:3000'];

  it('allows safe methods without origin headers', () => {
    expect(isAllowedMutationOrigin('GET', undefined, undefined, allowlist)).toBe(true);
    expect(isAllowedMutationOrigin('OPTIONS', undefined, undefined, allowlist)).toBe(true);
  });

  it('allows an exact configured Origin', () => {
    expect(isAllowedMutationOrigin('POST', 'https://admin.nunadventure.com', undefined, allowlist)).toBe(true);
  });

  it('uses Referer only when Origin is absent', () => {
    expect(isAllowedMutationOrigin('PATCH', undefined, 'https://admin.nunadventure.com/settings/profile', allowlist)).toBe(true);
  });

  it('rejects missing, null, malformed, and untrusted origins', () => {
    expect(isAllowedMutationOrigin('POST', undefined, undefined, allowlist)).toBe(false);
    expect(isAllowedMutationOrigin('POST', 'null', undefined, allowlist)).toBe(false);
    expect(isAllowedMutationOrigin('POST', undefined, 'not a url', allowlist)).toBe(false);
    expect(isAllowedMutationOrigin('DELETE', 'https://evil.example', undefined, allowlist)).toBe(false);
  });

  it('does not fall back to Referer when a supplied Origin is invalid', () => {
    expect(isAllowedMutationOrigin('POST', 'https://evil.example', 'https://admin.nunadventure.com', allowlist)).toBe(false);
  });
});
