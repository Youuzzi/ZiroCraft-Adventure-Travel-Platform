import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiRequest } from '../../../../src/common/request-context.js';
import { AuthService } from '../../../../src/modules/identity-access/auth/auth.service.js';
import { SessionAuthGuard } from
  '../../../../src/modules/identity-access/auth/session-auth.guard.js';
import { PermissionsGuard } from
  '../../../../src/modules/identity-access/authorization/permissions.guard.js';
import { PaymentReadController } from '../../../../src/modules/payment/payment-read.controller.js';
import { PaymentReadService } from '../../../../src/modules/payment/payment-read.service.js';

const cookie = 'zc_admin_session=' + 's'.repeat(43);
const ids = {
  transaction: '11111111-1111-4111-8111-111111111111',
  obligation: '22222222-2222-4222-8222-222222222222',
  booking: '33333333-3333-4333-8333-333333333333',
};

describe('PaymentReadController HTTP permissions', () => {
  let app: INestApplication;
  let baseUrl: string;
  let currentUser: Record<string, unknown>;
  const listTransactions = vi.fn().mockResolvedValue({ data: [], meta: { total: 0 } });
  const transactionDetail = vi.fn().mockResolvedValue({ data: { transactionReference: 'PAY-1' } });
  const obligationDetail = vi.fn().mockResolvedValue({ data: { status: 'OPEN' } });
  const obligationDetailByBookingReference = vi
    .fn()
    .mockResolvedValue({ data: { status: 'OPEN' } });
  const bookingAllocations = vi.fn().mockResolvedValue({ data: [] });
  const bookingAllocationsByReference = vi.fn().mockResolvedValue({ data: [] });

  beforeEach(async () => {
    currentUser = {
      sessionId: 'payment-read-session',
      userId: '44444444-4444-4444-8444-444444444444',
      email: 'admin@example.invalid',
      displayName: 'Admin',
      permissions: ['payment.transaction.read'],
      mfaEnabled: false,
    };
    listTransactions.mockClear();
    transactionDetail.mockClear();
    obligationDetail.mockClear();
    obligationDetailByBookingReference.mockClear();
    bookingAllocations.mockClear();
    bookingAllocationsByReference.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [PaymentReadController],
      providers: [
        {
          provide: PaymentReadService,
          useValue: {
            listTransactions,
            transactionDetail,
            obligationDetail,
            obligationDetailByBookingReference,
            bookingAllocations,
            bookingAllocationsByReference,
          },
        },
        { provide: AuthService, useValue: { authenticateSession: vi.fn(async () => currentUser) } },
        SessionAuthGuard,
        PermissionsGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((request: ApiRequest, _response: Response, next: NextFunction) => {
      request.requestId = 'payment-read-http-test';
      next();
    });
    await app.listen(0, '127.0.0.1');
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}`;
  });
  afterEach(async () => {
    await app.close();
  });

  it('authorizes transaction list and detail with the transaction read grant only', async () => {
    expect(
      (
        await fetch(`${baseUrl}/admin/payments/transactions?page=1&pageSize=20`, {
          headers: { cookie },
        })
      ).status,
    ).toBe(200);
    expect(listTransactions).toHaveBeenCalledWith(
      expect.objectContaining({ page: '1', pageSize: '20' }),
      currentUser['userId'],
      expect.objectContaining({ requestId: 'payment-read-http-test' }),
    );
    expect(
      (
        await fetch(`${baseUrl}/admin/payments/transactions/${ids.transaction}`, {
          headers: { cookie },
        })
      ).status,
    ).toBe(200);
    expect(transactionDetail).toHaveBeenCalledWith(
      ids.transaction,
      currentUser['userId'],
      expect.objectContaining({ requestId: 'payment-read-http-test' }),
    );
    currentUser = { ...currentUser, permissions: ['payment.obligation.read'] };
    expect(
      (await fetch(`${baseUrl}/admin/payments/transactions`, { headers: { cookie } })).status,
    ).toBe(403);
  });
  it('supports Booking-reference lookup without exposing raw UUID inputs to the UI', async () => {
    currentUser = { ...currentUser, permissions: ['payment.obligation.read'] };
    const obligation = await fetch(
      `${baseUrl}/admin/payments/obligations/by-booking/BKG-NUN-0001`,
      { headers: { cookie } },
    );
    expect(obligation.status).toBe(200);
    expect(obligationDetailByBookingReference).toHaveBeenCalledWith(
      'BKG-NUN-0001',
      currentUser['userId'],
      expect.objectContaining({ requestId: 'payment-read-http-test' }),
    );

    currentUser = { ...currentUser, permissions: ['payment.allocation.read'] };
    const allocation = await fetch(
      `${baseUrl}/admin/bookings/payment-allocations/by-reference/BKG-NUN-0001`,
      { headers: { cookie } },
    );
    expect(allocation.status).toBe(200);
    expect(bookingAllocationsByReference).toHaveBeenCalledWith(
      'BKG-NUN-0001',
      currentUser['userId'],
      expect.objectContaining({ requestId: 'payment-read-http-test' }),
    );
  });

  it(
    'keeps obligation and allocation reads separately permissioned and non-cacheable',
    async () => {
      currentUser = { ...currentUser, permissions: ['payment.obligation.read'] };
      const obligation = await fetch(`${baseUrl}/admin/payments/obligations/${ids.obligation}`, {
        headers: { cookie },
      });
      expect(obligation.status).toBe(200);
      expect(obligation.headers.get('cache-control')).toBe('private, no-store');
      expect(
        (
          await fetch(`${baseUrl}/admin/bookings/${ids.booking}/payment-allocations`, {
            headers: { cookie },
          })
        ).status,
      ).toBe(403);
      currentUser = { ...currentUser, permissions: ['payment.allocation.read'] };
      expect(
        (
          await fetch(`${baseUrl}/admin/bookings/${ids.booking}/payment-allocations`, {
            headers: { cookie },
          })
        ).status,
      ).toBe(200);
      expect(bookingAllocations).toHaveBeenCalledWith(
        ids.booking,
        currentUser['userId'],
        expect.objectContaining({ requestId: 'payment-read-http-test' }),
      );
      expect(obligationDetail).toHaveBeenCalledWith(
        ids.obligation,
        currentUser['userId'],
        expect.objectContaining({ requestId: 'payment-read-http-test' }),
      );
    },
  );
});
