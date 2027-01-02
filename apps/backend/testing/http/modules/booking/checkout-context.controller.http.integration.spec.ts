import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { Test } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimitService } from '../../../../src/modules/identity-access/security/rate-limit.service.js';
import { CsrfTokenService } from '../../../../src/modules/identity-access/security/csrf-token.service.js';
import { CheckoutContextController } from '../../../../src/modules/booking/checkout-context.controller.js';
import { CheckoutContextService } from '../../../../src/modules/booking/checkout-context.service.js';

describe('Public checkout context HTTP route', () => {
  let app: INestApplication;
  let baseUrl: string;
  const contexts = { create: vi.fn() };
  const rateLimit = { consume: vi.fn().mockResolvedValue(undefined) };
  const csrf = { assertConfigured: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    rateLimit.consume.mockResolvedValue(undefined);
    contexts.create.mockImplementation(async (_body, _key, _request, response) => {
      response.setHeader(
        'Set-Cookie',
        'zc_checkout_context=opaque; Path=/; HttpOnly; SameSite=Lax',
      );
      return {
        contextId: randomUUID(),
        checkoutKind: 'OPEN_TRIP_BOOKING',
        departureId: '11111111-1111-4111-8111-111111111111',
        participantCount: 2,
        participantSlots: [
          { checkoutParticipantSlotId: randomUUID(), slotNumber: 1 },
          { checkoutParticipantSlotId: randomUUID(), slotNumber: 2 },
        ],
        expiresAt: new Date(Date.now() + 1_800_000).toISOString(),
        absoluteExpiresAt: new Date(Date.now() + 7_200_000).toISOString(),
        csrfToken: 'opaque-csrf-token',
      };
    });
    const moduleRef = await Test.createTestingModule({
      controllers: [CheckoutContextController],
      providers: [
        { provide: CheckoutContextService, useValue: contexts },
        { provide: RateLimitService, useValue: rateLimit },
        { provide: CsrfTokenService, useValue: csrf },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(
      (request: Request & { requestId?: string }, _response: Response, next: NextFunction) => {
        request.requestId = randomUUID();
        next();
      },
    );
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = 'http://127.0.0.1:' + address.port;
  });

  afterEach(async () => {
    await app.close();
  });

  it('creates a no-store bootstrap response with cookie capability and CSRF token', async () => {
    const response = await fetch(baseUrl + '/public/checkout/contexts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'checkout-key-0001' },
      body: JSON.stringify({
        checkoutKind: 'OPEN_TRIP_BOOKING',
        departureId: '11111111-1111-4111-8111-111111111111',
        participantCount: 2,
      }),
    });
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('vary')).toContain('Cookie');
    expect(response.headers.get('set-cookie')).toContain('zc_checkout_context=opaque');
    expect(await response.json()).toMatchObject({
      checkoutKind: 'OPEN_TRIP_BOOKING',
      participantCount: 2,
      participantSlots: [{ slotNumber: 1 }, { slotNumber: 2 }],
      csrfToken: 'opaque-csrf-token',
    });
    expect(csrf.assertConfigured).toHaveBeenCalledOnce();
    expect(rateLimit.consume).toHaveBeenCalledOnce();
    expect(contexts.create).toHaveBeenCalledOnce();
  });

  it('rejects an unsupported legacy offer target before service execution', async () => {
    const response = await fetch(baseUrl + '/public/checkout/contexts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'checkout-key-0002' },
      body: JSON.stringify({
        checkoutKind: 'PRIVATE_TRIP_OFFER_ACCEPTANCE',
        departureId: '11111111-1111-4111-8111-111111111111',
        participantCount: 2,
      }),
    });
    expect(response.status).toBe(400);
    expect(contexts.create).not.toHaveBeenCalled();
  });
});
