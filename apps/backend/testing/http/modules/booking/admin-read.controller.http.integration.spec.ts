import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiRequest } from '../../../../src/common/request-context.js';
import { AuthService } from '../../../../src/modules/identity-access/auth/auth.service.js';
import { SessionAuthGuard } from '../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { PermissionsGuard } from '../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { BookingReadController } from '../../../../src/modules/booking/admin-read.controller.js';
import { BookingReadService } from '../../../../src/modules/booking/admin-read.service.js';

const bookingId = '11111111-1111-4111-8111-111111111111';
const cookie = 'zc_admin_session=' + 's'.repeat(43);

describe('BookingReadController HTTP authorization', () => {
  let app: INestApplication;
  let baseUrl: string;
  let currentUser: Record<string, unknown>;
  const list = vi.fn().mockResolvedValue({ data: [], meta: { limit: 50, offset: 0, total: 0 } });
  const detail = vi.fn().mockResolvedValue({ data: { bookingReference: 'NUN-ABC123' } });

  beforeEach(async () => {
    currentUser = {
      sessionId: 'booking-read-session',
      userId: '33333333-3333-4333-8333-333333333333',
      email: 'admin@example.invalid',
      displayName: 'Admin',
      permissions: ['booking.read'],
      mfaEnabled: false,
    };
    list.mockClear();
    detail.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [BookingReadController],
      providers: [
        { provide: BookingReadService, useValue: { list, detail } },
        { provide: AuthService, useValue: { authenticateSession: vi.fn(async () => currentUser) } },
        SessionAuthGuard,
        PermissionsGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((request: ApiRequest, _response: Response, next: NextFunction) => {
      request.requestId = 'booking-read-http-test';
      next();
    });
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it('allows booking.read to read a Booking detail without requiring PII permissions', async () => {
    const response = await fetch(`${baseUrl}/admin/bookings/${bookingId}`, { headers: { cookie } });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toMatchObject({ data: { bookingReference: 'NUN-ABC123' } });
    expect(detail).toHaveBeenCalledWith(bookingId);
  });

  it('rejects readers without booking.read before calling the service', async () => {
    currentUser = { ...currentUser, permissions: ['participant.pii.read'] };
    const response = await fetch(`${baseUrl}/admin/bookings/${bookingId}`, { headers: { cookie } });

    expect(response.status).toBe(403);
    expect(detail).not.toHaveBeenCalled();
  });
});
