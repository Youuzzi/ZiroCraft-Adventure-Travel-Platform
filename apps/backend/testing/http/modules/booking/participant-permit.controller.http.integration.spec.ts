import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiRequest } from '../../../../src/common/request-context.js';
import { AuthService } from '../../../../src/modules/identity-access/auth/auth.service.js';
import { SessionAuthGuard } from '../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { PermissionsGuard } from '../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../../../../src/modules/identity-access/security/csrf.guard.js';
import { CsrfTokenService } from '../../../../src/modules/identity-access/security/csrf-token.service.js';
import { ParticipantPermitController } from '../../../../src/modules/booking/participant-permit.controller.js';
import { ParticipantPermitService } from '../../../../src/modules/booking/participant-permit.service.js';

const departureId = '11111111-1111-4111-8111-111111111111';
const cookie = 'zc_admin_session=' + 's'.repeat(43);

describe('ParticipantPermitController HTTP authorization', () => {
  let app: INestApplication;
  let baseUrl: string;
  let currentUser: Record<string, unknown>;
  const list = vi.fn().mockResolvedValue({ participants: [] });
  const recordCode = vi
    .fn()
    .mockResolvedValue({ operationId: '44444444-4444-4444-8444-444444444444' });

  beforeEach(async () => {
    currentUser = {
      sessionId: 'permit-session',
      userId: '33333333-3333-4333-8333-333333333333',
      email: 'admin@example.invalid',
      displayName: 'Admin',
      permissions: ['participant.permit.read'],
      mfaEnabled: false,
    };
    list.mockClear();
    recordCode.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [ParticipantPermitController],
      providers: [
        { provide: ParticipantPermitService, useValue: { list, recordCode } },
        {
          provide: AuthService,
          useValue: { authenticateSession: vi.fn(async () => currentUser) },
        },
        SessionAuthGuard,
        PermissionsGuard,
        {
          provide: CsrfTokenService,
          useValue: {
            verify: vi.fn(
              (session: string, token: string) =>
                session === 's'.repeat(43) && token === 'valid-csrf-token',
            ),
          },
        },
        CsrfGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((request: ApiRequest, _response: Response, next: NextFunction) => {
      request.requestId = 'permit-http-test';
      next();
    });
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app?.close();
  });

  it('allows the dedicated permit reader and marks the response non-cacheable', async () => {
    const response = await fetch(`${baseUrl}/admin/operations/departures/${departureId}/permits`, {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('vary')).toBe('Cookie, Origin');
    expect(list).toHaveBeenCalledOnce();
  });

  it('rejects access without the dedicated permission before service access', async () => {
    currentUser = {
      ...currentUser,
      permissions: ['participant.read', 'participant.pii.read'],
    };
    const response = await fetch(`${baseUrl}/admin/operations/departures/${departureId}/permits`, {
      headers: { cookie },
    });
    expect(response.status).toBe(403);
    expect(list).not.toHaveBeenCalled();
  });

  it('requires the separate manage permission and cookie CSRF protection for mutation', async () => {
    currentUser = { ...currentUser, permissions: ['participant.permit.read'] };
    const denied = await fetch(
      `${baseUrl}/admin/operations/departures/${departureId}/permits/NUN-P-1`,
      {
        method: 'PUT',
        headers: { cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hikingBookingCode: 'IZIN-1',
          expectedUpdatedAt: '2026-12-26T10:00:00.000Z',
        }),
      },
    );
    expect(denied.status).toBe(403);

    currentUser = {
      ...currentUser,
      permissions: ['participant.permit.manage'],
    };
    const csrfDenied = await fetch(
      `${baseUrl}/admin/operations/departures/${departureId}/permits/NUN-P-1`,
      {
        method: 'PUT',
        headers: {
          cookie,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'permit-http-key-1',
        },
        body: JSON.stringify({
          hikingBookingCode: 'IZIN-1',
          expectedUpdatedAt: '2026-12-26T10:00:00.000Z',
        }),
      },
    );
    expect(csrfDenied.status).toBe(403);
    expect(recordCode).not.toHaveBeenCalled();
  });

  it('passes the participant reference from the authorized route to the service', async () => {
    currentUser = {
      ...currentUser,
      permissions: ['participant.permit.manage'],
    };
    const response = await fetch(
      `${baseUrl}/admin/operations/departures/${departureId}/permits/NUN-P-42`,
      {
        method: 'PUT',
        headers: {
          cookie,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'permit-http-key-valid',
          'x-csrf-token': 'valid-csrf-token',
        },
        body: JSON.stringify({
          hikingBookingCode: 'IZIN-42',
          expectedUpdatedAt: '2026-12-26T10:00:00.000Z',
        }),
      },
    );

    expect(response.status).toBe(200);
    expect(recordCode).toHaveBeenCalledWith(
      departureId,
      'NUN-P-42',
      expect.objectContaining({ hikingBookingCode: 'IZIN-42' }),
      'permit-http-key-valid',
      currentUser.userId,
      expect.objectContaining({ requestId: 'permit-http-test' }),
    );
  });
});
