import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { PublicAccessGrantService } from '../../../../src/modules/public-access/public-access-grant.service.js';

const hmacKey = Buffer.alloc(32, 7).toString('base64');
const originalNodeEnv = process.env.NODE_ENV;

describe('PublicAccessGrantService', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = hmacKey;
    delete process.env.PUBLIC_BOOKING_ACCESS_GRACE_DAYS;
    delete process.env.PUBLIC_PRIVATE_TRIP_ACCESS_TTL_DAYS;
  });

  afterEach(() => {
    if (originalNodeEnv) process.env.NODE_ENV = originalNodeEnv;
    else delete process.env.NODE_ENV;
    delete process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
    delete process.env.PUBLIC_BOOKING_ACCESS_GRACE_DAYS;
    delete process.env.PUBLIC_PRIVATE_TRIP_ACCESS_TTL_DAYS;
  });

  it('issues a random 256-bit Booking token and persists only its HMAC digest', async () => {
    const bookingId = '11111111-1111-4111-8111-111111111111';
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([{ id: bookingId }])
      .mockResolvedValueOnce([{ expires_at: new Date(Date.now() + 40 * 86_400_000) }]);
    const service = new PublicAccessGrantService();

    const grant = await service.issueBookingGrant(
      { $queryRaw: queryRaw, $executeRaw: vi.fn() } as never,
      bookingId,
      new Date(Date.now() + 10 * 86_400_000),
      null,
    );

    expect(grant.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [template, ...values] = queryRaw.mock.calls[1] as unknown as [
      TemplateStringsArray,
      ...unknown[],
    ];
    expect(template.join(' ')).toContain('access_token_hash');
    expect(Buffer.isBuffer(values[1])).toBe(true);
    expect((values[1] as Buffer).length).toBe(32);
    expect(values).not.toContain(grant.token);
  });

  it('validates Booking grants using the same HMAC digest and only updates last_used_at', async () => {
    const token = Buffer.alloc(32, 9).toString('base64url');
    const queryRaw = vi.fn().mockResolvedValue([{ id: 'grant-id' }]);
    const service = new PublicAccessGrantService();

    await expect(
      service.validateBookingGrant(
        { $queryRaw: queryRaw, $executeRaw: vi.fn() } as never,
        '11111111-1111-4111-8111-111111111111',
        token,
      ),
    ).resolves.toBe(true);

    const [, ...values] = queryRaw.mock.calls[0] as unknown as [TemplateStringsArray, ...unknown[]];
    const expected = createHmac('sha256', Buffer.from(hmacKey, 'base64'))
      .update('booking')
      .update('\0')
      .update(token)
      .digest();
    expect((values[1] as Buffer).equals(expected)).toBe(true);
  });

  it('revokes an existing Request grant before creating a fresh 180-day grant', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([{ status: 'SUBMITTED' }])
      .mockResolvedValueOnce([{ expires_at: new Date(Date.now() + 180 * 86_400_000) }]);
    const executeRaw = vi.fn().mockResolvedValue(1);
    const service = new PublicAccessGrantService();

    const grant = await service.issuePrivateTripRequestGrant(
      { $queryRaw: queryRaw, $executeRaw: executeRaw } as never,
      '22222222-2222-4222-8222-222222222222',
    );

    expect(grant.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(executeRaw).toHaveBeenCalledTimes(1);
    const [template, ...values] = queryRaw.mock.calls[1] as unknown as [
      TemplateStringsArray,
      ...unknown[],
    ];
    expect(template.join(' ')).toContain("INTERVAL '1 day'");
    expect(values[2]).toBe(180);
  });

  it('refuses to issue a Request grant after conversion or closure', async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ status: 'CONVERTED' }]);
    const service = new PublicAccessGrantService();
    await expect(
      service.issuePrivateTripRequestGrant(
        { $queryRaw: queryRaw, $executeRaw: vi.fn() } as never,
        '22222222-2222-4222-8222-222222222222',
      ),
    ).rejects.toThrow('Closed or converted Request');
  });

  it('uses host-only Secure HttpOnly SameSite=Lax cookies', () => {
    const service = new PublicAccessGrantService();
    const response = { cookie: vi.fn(), clearCookie: vi.fn() };
    const reference = 'BK-2026-0001';
    const name = service.bookingCookieName(reference);
    const path = service.bookingCookiePath(reference);
    service.setAccessCookie(
      response as never,
      name,
      'opaque-token',
      new Date(Date.now() + 60_000),
      path,
    );

    expect(name).toBe('__Secure-booking-access-BK-2026-0001');
    expect(path).toBe('/api/v1/public/bookings/BK-2026-0001');
    expect(response.cookie).toHaveBeenCalledWith(
      name,
      'opaque-token',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path,
      }),
    );
    expect(response.cookie.mock.calls[0]?.[2]).not.toHaveProperty('domain');
    service.clearAccessCookie(response as never, name, path);
    expect(response.clearCookie).toHaveBeenCalledWith(name, expect.objectContaining({ path }));
  });

  it('rejects malformed tokens without querying persistence', async () => {
    const queryRaw = vi.fn();
    const service = new PublicAccessGrantService();
    await expect(
      service.validateBookingGrant(
        { $queryRaw: queryRaw, $executeRaw: vi.fn() } as never,
        '11111111-1111-4111-8111-111111111111',
        'bad',
      ),
    ).resolves.toBe(false);
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
