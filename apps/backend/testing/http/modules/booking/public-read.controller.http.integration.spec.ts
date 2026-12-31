import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimitService } from '../../../../src/modules/identity-access/security/rate-limit.service.js';
import { PublicAccessGrantService } from '../../../../src/modules/public-access/grant.service.js';
import { BookingPublicReadController } from '../../../../src/modules/booking/public-read.controller.js';
import { BookingPublicReadService } from '../../../../src/modules/booking/public-read.service.js';

describe('Booking public summary HTTP route', () => {
  let app: INestApplication;
  let baseUrl: string;
  const bookings = { summary: vi.fn() };
  const publicAccess = { bookingCookieName: vi.fn() };
  const rateLimit = { consume: vi.fn() };
  const cookieName = 'zc_booking_access_NUN-ABC123';
  const token = 'a'.repeat(43);

  beforeEach(async () => {
    vi.resetAllMocks();
    publicAccess.bookingCookieName.mockReturnValue(cookieName);
    bookings.summary.mockResolvedValue({
      data: {
        bookingReference: 'NUN-ABC123',
        bookingStatus: 'CONFIRMED',
        participantCount: 2,
        currency: 'IDR',
        trip: { title: 'Gunung Test' },
        departure: { reference: 'DEP-ABC123' },
        snapshot: { meetingPoint: { name: 'Basecamp' }, itinerary: [] },
        payment: { plan: 'FULL', status: 'PAID' },
      },
    });
    const moduleRef = await Test.createTestingModule({
      controllers: [BookingPublicReadController],
      providers: [
        { provide: BookingPublicReadService, useValue: bookings },
        { provide: PublicAccessGrantService, useValue: publicAccess },
        { provide: RateLimitService, useValue: rateLimit },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(
      (request: Request & { requestId?: string }, _response: Response, next: NextFunction) => {
        request.requestId = 'booking-public-read-http-test';
        next();
      },
    );
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns a no-store safe summary with a valid scoped booking cookie', async () => {
    const response = await fetch(`${baseUrl}/public/bookings/NUN-ABC123/summary`, {
      headers: { cookie: `${cookieName}=${token}` },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('vary')).toBe('Cookie, Origin');
    expect(await response.json()).toMatchObject({
      data: { bookingReference: 'NUN-ABC123', trip: { title: 'Gunung Test' } },
      meta: { requestId: 'booking-public-read-http-test' },
    });
    expect(rateLimit.consume).toHaveBeenCalledWith(
      'PUBLIC_BOOKING_SUMMARY_READ',
      expect.any(String),
      expect.anything(),
      expect.anything(),
      'booking-public-read-http-test',
    );
    expect(bookings.summary).toHaveBeenCalledWith('NUN-ABC123', token);
  });

  it('rejects missing and duplicate access cookies without calling the summary service', async () => {
    const missing = await fetch(`${baseUrl}/public/bookings/NUN-ABC123/summary`);
    const duplicate = await fetch(`${baseUrl}/public/bookings/NUN-ABC123/summary`, {
      headers: { cookie: `${cookieName}=${token}; ${cookieName}=${token}` },
    });

    expect(missing.status).toBe(403);
    expect(duplicate.status).toBe(403);
    expect(bookings.summary).not.toHaveBeenCalled();
  });
});
