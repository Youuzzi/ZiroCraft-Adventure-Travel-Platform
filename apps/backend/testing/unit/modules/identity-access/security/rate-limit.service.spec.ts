import { randomBytes } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RateLimitService } from '../../../../../src/modules/identity-access/security/rate-limit.service.js';

const previousKey = process.env.RATE_LIMIT_HMAC_KEY;
afterEach(() => {
  if (previousKey === undefined) delete process.env.RATE_LIMIT_HMAC_KEY;
  else process.env.RATE_LIMIT_HMAC_KEY = previousKey;
});

describe('RateLimitService', () => {
  it('writes separate account and client IP buckets', async () => {
    process.env.RATE_LIMIT_HMAC_KEY = randomBytes(32).toString('base64');
    const query = vi.fn().mockResolvedValue([{ attempt_count: 1, blocked_until: null }]);
    const audit = { record: vi.fn() };
    const service = new RateLimitService(
      { $queryRaw: query, $executeRaw: vi.fn() } as never,
      audit as never,
    );
    const response = { setHeader: vi.fn() };

    await expect(
      service.consume(
        'AUTH_LOGIN',
        'admin@example.com',
        '127.0.0.1',
        response as never,
        'request-1',
      ),
    ).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledTimes(2);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('fails closed when the HMAC key is missing', async () => {
    delete process.env.RATE_LIMIT_HMAC_KEY;
    const query = vi.fn();
    const service = new RateLimitService(
      { $queryRaw: query } as never,
      { record: vi.fn() } as never,
    );

    await expect(
      service.consume(
        'AUTH_LOGIN',
        'admin@example.com',
        '127.0.0.1',
        { setHeader: vi.fn() } as never,
        'request-2',
      ),
    ).rejects.toThrow('RATE_LIMIT_HMAC_KEY');
    expect(query).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After and records a sanitized audit event', async () => {
    process.env.RATE_LIMIT_HMAC_KEY = randomBytes(32).toString('base64');
    const query = vi.fn().mockResolvedValue([
      {
        attempt_count: 5,
        blocked_until: new Date(Date.now() + 60_000),
      },
    ]);
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const response = { setHeader: vi.fn() };
    const service = new RateLimitService({ $queryRaw: query } as never, audit as never);

    const error = await service
      .consume('MFA_STEP_UP', 'user-1', '127.0.0.1', response as never, 'request-3')
      .catch((value: unknown) => value);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'RATE_LIMIT_TRIGGERED',
        outcome: 'DENIED',
        requestId: 'request-3',
      }),
    );
  });
});
