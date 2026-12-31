import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiRequest } from '../../../../src/common/request-context.js';
import { MidtransWebhookController } from '../../../../src/modules/payment/midtrans-webhook.controller.js';
import { PaymentAttemptService } from '../../../../src/modules/payment/attempt.service.js';

describe('Midtrans webhook HTTP route', () => {
  let app: INestApplication;
  let baseUrl: string;
  const handleNotification = vi.fn().mockResolvedValue({ acknowledged: true });

  beforeEach(async () => {
    handleNotification.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [MidtransWebhookController],
      providers: [{ provide: PaymentAttemptService, useValue: { handleNotification } }],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((request: ApiRequest, _response: Response, next: NextFunction) => {
      request.requestId = 'midtrans-webhook-http-test';
      next();
    });
    await app.listen(0, '127.0.0.1');
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it('accepts provider notification only on the exact route and passes body to verified service', async () => {
    const response = await fetch(baseUrl + '/public/payments/midtrans/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: 'NUN-SYNTHETIC',
        status_code: '200',
        gross_amount: '10000.00',
      }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      data: { acknowledged: true },
      meta: { requestId: 'midtrans-webhook-http-test' },
    });
    expect(handleNotification).toHaveBeenCalledWith(
      { order_id: 'NUN-SYNTHETIC', status_code: '200', gross_amount: '10000.00' },
      'midtrans-webhook-http-test',
      expect.any(String),
    );
    expect(
      (await fetch(baseUrl + '/public/payments/midtrans/notification', { method: 'POST' })).status,
    ).toBe(404);
  });
});
