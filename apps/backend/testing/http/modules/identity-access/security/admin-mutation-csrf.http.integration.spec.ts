import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiRequest } from '../../../../../src/common/request-context.js';
import { AuthService } from '../../../../../src/modules/identity-access/auth/auth.service.js';
import { SessionAuthGuard } from '../../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { PermissionsGuard } from '../../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { StepUpGuard } from '../../../../../src/modules/identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../../../../../src/modules/identity-access/security/csrf.guard.js';
import { CsrfTokenService } from '../../../../../src/modules/identity-access/security/csrf-token.service.js';
import { ExpenseController } from '../../../../../src/modules/expense/expense.controller.js';
import { ExpenseService } from '../../../../../src/modules/expense/expense.service.js';
import { FinanceAdjustmentController } from '../../../../../src/modules/finance-adjustment/finance-adjustment.controller.js';
import { FinanceAdjustmentService } from '../../../../../src/modules/finance-adjustment/finance-adjustment.service.js';
import { PaymentExceptionsController } from '../../../../../src/modules/payment-exceptions/payment-exceptions.controller.js';
import { PaymentExceptionsService } from '../../../../../src/modules/payment-exceptions/payment-exceptions.service.js';
import { CrewProfilesController } from '../../../../../src/modules/operations/crew-profiles/crew-profiles.controller.js';
import { CrewProfilesService } from '../../../../../src/modules/operations/crew-profiles/crew-profiles.service.js';
import { CrewRosterController } from '../../../../../src/modules/operations/crew-roster/crew-roster.controller.js';
import { CrewRosterService } from '../../../../../src/modules/operations/crew-roster/crew-roster.service.js';

const sessionToken = 's'.repeat(43);
let csrfToken: string;
const cookie = `zc_admin_session=${sessionToken}`;
const uuid = '00000000-0000-4000-8000-000000000001';

describe('Admin mutation CSRF HTTP authorization', () => {
  let app: INestApplication;
  let baseUrl: string;
  let currentUser: Record<string, unknown>;
  const originalCsrfKey = process.env.CSRF_HMAC_KEY;

  const services = {
    expenses: { voidExpense: vi.fn().mockResolvedValue({ ok: true }) },
    adjustments: { create: vi.fn().mockResolvedValue({ ok: true }) },
    paymentExceptions: {
      createReturnAttempt: vi.fn().mockResolvedValue({ ok: true }),
      markAttemptUnknown: vi.fn().mockResolvedValue({ ok: true }),
      failAttempt: vi.fn().mockResolvedValue({ ok: true }),
      succeedAttempt: vi.fn().mockResolvedValue({ ok: true }),
      close: vi.fn().mockResolvedValue({ ok: true }),
    },
    crewProfiles: {
      create: vi.fn().mockResolvedValue({ ok: true }),
      update: vi.fn().mockResolvedValue({ ok: true }),
      deactivate: vi.fn().mockResolvedValue({ ok: true }),
    },
    crewRoster: {
      create: vi.fn().mockResolvedValue({ ok: true }),
      update: vi.fn().mockResolvedValue({ ok: true }),
      remove: vi.fn().mockResolvedValue({ ok: true }),
    },
  };

  beforeEach(async () => {
    process.env.CSRF_HMAC_KEY = Buffer.alloc(32, 7).toString('base64');
    csrfToken = new CsrfTokenService().create(sessionToken);
    currentUser = {
      sessionId: 'session-1',
      userId: 'user-1',
      email: 'owner@example.test',
      displayName: 'Owner',
      permissions: [
        'finance.expense.void',
        'finance.adjustment.create',
        'payment.exception.resolve',
        'crew.manage',
        'operations.crew.roster.manage',
      ],
      mfaEnabled: true,
      mfaMethod: 'TOTP',
      mfaVerifiedAt: new Date().toISOString(),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [
        ExpenseController,
        FinanceAdjustmentController,
        PaymentExceptionsController,
        CrewProfilesController,
        CrewRosterController,
      ],
      providers: [
        { provide: ExpenseService, useValue: services.expenses },
        { provide: FinanceAdjustmentService, useValue: services.adjustments },
        { provide: PaymentExceptionsService, useValue: services.paymentExceptions },
        { provide: CrewProfilesService, useValue: services.crewProfiles },
        { provide: CrewRosterService, useValue: services.crewRoster },
        { provide: AuthService, useValue: { authenticateSession: vi.fn(async () => currentUser) } },
        SessionAuthGuard,
        PermissionsGuard,
        StepUpGuard,
        CsrfTokenService,
        CsrfGuard,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use((request: ApiRequest, _response: Response, next: NextFunction) => {
      request.requestId = 'csrf-test-request';
      next();
    });
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app.close();
    if (originalCsrfKey === undefined) delete process.env.CSRF_HMAC_KEY;
    else process.env.CSRF_HMAC_KEY = originalCsrfKey;
    vi.clearAllMocks();
  });

  it('rejects all 13 cookie-authenticated mutations without or with an invalid CSRF token and accepts a valid session-bound token', async () => {
    const cases: Array<{ method: string; path: string }> = [
      { method: 'POST', path: `/admin/finance/expenses/${uuid}/void` },
      { method: 'POST', path: '/admin/finance/adjustments' },
      { method: 'POST', path: `/admin/payment-exceptions/${uuid}/return-payout-attempts` },
      { method: 'POST', path: `/admin/payment-exception-return-payout-attempts/${uuid}/unknown` },
      { method: 'POST', path: `/admin/payment-exception-return-payout-attempts/${uuid}/fail` },
      { method: 'POST', path: `/admin/payment-exception-return-payout-attempts/${uuid}/succeed` },
      { method: 'POST', path: `/admin/payment-exceptions/${uuid}/resolutions` },
      { method: 'POST', path: '/admin/crew' },
      { method: 'PUT', path: `/admin/crew/${uuid}` },
      { method: 'POST', path: `/admin/crew/${uuid}/deactivate` },
      { method: 'POST', path: `/admin/operations/departures/${uuid}/crew-roster` },
      { method: 'PUT', path: `/admin/operations/departures/${uuid}/crew-roster/${uuid}` },
      { method: 'DELETE', path: `/admin/operations/departures/${uuid}/crew-roster/${uuid}` },
    ];

    for (const route of cases) {
      const blocked = await fetch(`${baseUrl}${route.path}`, {
        method: route.method,
        headers: { cookie, 'content-type': 'application/json' },
        ...(route.method === 'DELETE' ? {} : { body: JSON.stringify({}) }),
      });
      expect(blocked.status, `${route.method} ${route.path} without CSRF`).toBe(403);

      const invalid = await fetch(`${baseUrl}${route.path}`, {
        method: route.method,
        headers: { cookie, 'x-csrf-token': 'x'.repeat(43), 'content-type': 'application/json' },
        ...(route.method === 'DELETE' ? {} : { body: JSON.stringify({}) }),
      });
      expect(invalid.status, `${route.method} ${route.path} with invalid CSRF`).toBe(403);

      const accepted = await fetch(`${baseUrl}${route.path}`, {
        method: route.method,
        headers: {
          cookie,
          'x-csrf-token': csrfToken,
          'content-type': 'application/json',
        },
        ...(route.method === 'DELETE' ? {} : { body: JSON.stringify({}) }),
      });
      expect(accepted.ok, `${route.method} ${route.path} with valid CSRF`).toBe(true);
    }
  });
});
