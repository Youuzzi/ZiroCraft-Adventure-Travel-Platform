import { describe, expect, it, vi } from 'vitest';
import { createOriginPolicyMiddleware } from '../../../src/security/origin-policy.js';

describe('Origin policy middleware', () => {
  const middleware = createOriginPolicyMiddleware(['https://admin.nunadventure.com']);

  it('allows an allowlisted browser mutation origin', () => {
    const request = {
      method: 'POST',
      headers: { origin: 'https://admin.nunadventure.com' },
      requestId: 'req-allowed',
    } as never;
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    middleware(request, response as never, next);

    expect(next).toHaveBeenCalledOnce();
  });

  it('rejects mutation requests with no Origin or Referer', () => {
    const request = { method: 'POST', headers: {}, requestId: 'req-missing' } as never;
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    middleware(request, response as never, next);

    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'ORIGIN_NOT_ALLOWED',
        requestId: 'req-missing',
      }),
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects an untrusted Origin even when Referer is allowlisted', () => {
    const request = {
      method: 'POST',
      headers: {
        origin: 'https://attacker.example',
        referer: 'https://admin.nunadventure.com/settings',
      },
      requestId: 'req-mismatch',
    } as never;
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    middleware(request, response as never, next);

    expect(response.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});
