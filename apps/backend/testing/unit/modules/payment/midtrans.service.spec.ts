import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MidtransService } from '../../../../src/modules/payment/midtrans.service.js';

const ENV_KEYS = [
  'MIDTRANS_ENVIRONMENT',
  'MIDTRANS_SERVER_KEY',
  'MIDTRANS_SIGNATURE_SECRET_KEY',
  'MIDTRANS_MERCHANT_ID',
] as const;
const previousEnv = new Map<string, string | undefined>();

describe('MidtransService', () => {
  beforeEach(() => {
    for (const key of ENV_KEYS) previousEnv.set(key, process.env[key]);
    process.env.MIDTRANS_ENVIRONMENT = 'sandbox';
    process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-test';
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY = 'signature-secret-test';
    process.env.MIDTRANS_MERCHANT_ID = 'M123456';
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = previousEnv.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    previousEnv.clear();
    vi.unstubAllGlobals();
  });

  it('creates a Snap transaction using sandbox and server-key Basic auth', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          token: 'snap-token',
          redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const service = new MidtransService();

    await expect(
      service.createSnapTransaction({
        orderId: 'NUN-BOOKING-0001',
        amount: '500000.00',
      }),
    ).resolves.toEqual({
      token: 'snap-token',
      redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token',
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://app.sandbox.midtrans.com/snap/v1/transactions');
    expect(options.method).toBe('POST');
    expect((options.headers as Record<string, string>).Authorization).toBe(
      'Basic ' + Buffer.from('SB-Mid-server-test:', 'utf8').toString('base64'),
    );
    expect(JSON.parse(String(options.body))).toEqual({
      transaction_details: { order_id: 'NUN-BOOKING-0001', gross_amount: 500000 },
    });
  });

  it('rejects Snap redirect URLs outside the configured Midtrans host', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            token: 'snap-token',
            redirect_url: 'https://attacker.example/collect',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(
      new MidtransService().createSnapTransaction({
        orderId: 'NUN-BOOKING-0001',
        amount: '500000',
      }),
    ).rejects.toMatchObject({
      response: { code: 'MIDTRANS_CREATE_RESPONSE_INVALID' },
    });
  });

  it('rejects fractional IDR and invalid order references before calling Midtrans', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = new MidtransService();

    await expect(
      service.createSnapTransaction({
        orderId: 'NUN-BOOKING-0001',
        amount: '500000.50',
      }),
    ).rejects.toMatchObject({ response: { code: 'MIDTRANS_REQUEST_INVALID' } });
    await expect(
      service.createSnapTransaction({
        orderId: 'invalid/order',
        amount: '500000',
      }),
    ).rejects.toMatchObject({ response: { code: 'MIDTRANS_REQUEST_INVALID' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns null when Snap has no Core API status yet', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new MidtransService();

    await expect(service.getTransactionStatus('NUN-BOOKING-0001')).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.sandbox.midtrans.com/v2/NUN-BOOKING-0001/status',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('maps the Midtrans HTTP 200 status_code 404 envelope to no selected payment status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status_code: '404',
            status_message: 'The requested resource is not found',
            id: 'synthetic-provider-request-id',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    await expect(
      new MidtransService().getTransactionStatus('NUN-BOOKING-0001'),
    ).resolves.toBeNull();
  });

  it('does not treat an unrelated or malformed 404 envelope as an absent Snap status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status_code: '404',
            status_message: 'Unexpected provider error',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    await expect(
      new MidtransService().getTransactionStatus('NUN-BOOKING-0001'),
    ).rejects.toMatchObject({
      response: { code: 'MIDTRANS_STATUS_RESPONSE_INVALID' },
    });
  });

  it('rejects a not-found envelope with unexpected provider fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status_code: '404',
            status_message: 'The requested resource is not found',
            order_id: 'OTHER-ORDER',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(
      new MidtransService().getTransactionStatus('NUN-BOOKING-0001'),
    ).rejects.toMatchObject({
      response: { code: 'MIDTRANS_STATUS_RESPONSE_INVALID' },
    });
  });

  it('maps provider authentication failures to a safe error without exposing response content', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('credential rejected', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      new MidtransService().createSnapTransaction({
        orderId: 'NUN-BOOKING-0001',
        amount: '10000',
      }),
    ).rejects.toMatchObject({
      response: { code: 'MIDTRANS_CREATE_OUTCOME_UNKNOWN', providerStatus: 401 },
    });
  });

  it('verifies Signature Secret Key and configured merchant ID', () => {
    const orderId = 'NUN-BOOKING-0001';
    const statusCode = '200';
    const grossAmount = '500000.00';
    const signature = createHash('sha512')
      .update(orderId + statusCode + grossAmount + 'signature-secret-test')
      .digest('hex');
    const service = new MidtransService();

    expect(
      service.verifyNotificationSignature({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: signature,
        merchant_id: 'M123456',
      }),
    ).toBe(true);
    expect(
      service.verifyNotificationSignature({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: signature,
        merchant_id: 'OTHER-MERCHANT',
      }),
    ).toBe(false);
    expect(
      service.verifyNotificationSignature({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: '1.00',
        signature_key: signature,
        merchant_id: 'M123456',
      }),
    ).toBe(false);
  });
});
