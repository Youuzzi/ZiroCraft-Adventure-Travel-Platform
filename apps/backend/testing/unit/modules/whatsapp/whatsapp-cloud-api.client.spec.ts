import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WhatsAppCloudApiClient } from '../../../../src/modules/whatsapp/whatsapp-cloud-api.client.js';

const ENV_KEYS = [
  'WHATSAPP_API_VERSION',
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
] as const;
const previousEnv = new Map<string, string | undefined>();

describe('WhatsAppCloudApiClient', () => {
  beforeEach(() => {
    for (const key of ENV_KEYS) previousEnv.set(key, process.env[key]);
    process.env.WHATSAPP_API_VERSION = 'v23.0';
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-access-token-never-log';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456789012345';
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

  it('reads only the safe business phone profile fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: '123456789012345',
          display_phone_number: '+1 555-0100',
          verified_name: 'NUN Adventure',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(new WhatsAppCloudApiClient().getPhoneProfile()).resolves.toEqual({
      phoneNumberId: '123456789012345',
      displayPhoneNumber: '+1 555-0100',
      verifiedName: 'NUN Adventure',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://graph.facebook.com/v23.0/123456789012345',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer test-access-token-never-log' },
      }),
    );
  });

  it('sends only an approved-template-shaped request and returns the provider message id', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          messages: [{ id: 'wamid.test-message' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      new WhatsAppCloudApiClient().sendTemplate({
        recipient: '+628123456789',
        templateName: 'payment_confirmed',
        languageCode: 'id',
        bodyParameters: ['NUN-BOOKING-1', 'Rp500.000'],
      }),
    ).resolves.toEqual({ providerMessageId: 'wamid.test-message' });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://graph.facebook.com/v23.0/123456789012345/messages');
    expect(options.method).toBe('POST');
    expect(JSON.parse(String(options.body))).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '628123456789',
      type: 'template',
      template: {
        name: 'payment_confirmed',
        language: { code: 'id' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'NUN-BOOKING-1' },
              { type: 'text', text: 'Rp500.000' },
            ],
          },
        ],
      },
    });
  });

  it('rejects malformed recipients and template identifiers before network access', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const client = new WhatsAppCloudApiClient();

    await expect(
      client.sendTemplate({
        recipient: '08123456789',
        templateName: 'payment_confirmed',
        languageCode: 'id',
      }),
    ).rejects.toMatchObject({ response: { code: 'WHATSAPP_TEMPLATE_REQUEST_INVALID' } });
    await expect(
      client.sendTemplate({
        recipient: '+628123456789',
        templateName: 'Payment Confirmed',
        languageCode: 'id',
      }),
    ).rejects.toMatchObject({ response: { code: 'WHATSAPP_TEMPLATE_REQUEST_INVALID' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed when credentials are missing and never calls the provider', async () => {
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(new WhatsAppCloudApiClient().getPhoneProfile()).rejects.toMatchObject({
      response: { code: 'WHATSAPP_PROVIDER_NOT_CONFIGURED' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('redacts provider error descriptions and returns only safe error codes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            message: 'Sensitive provider response and recipient details',
            code: 190,
            error_subcode: 460,
          },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      await new WhatsAppCloudApiClient().getPhoneProfile();
      throw new Error('Expected provider rejection');
    } catch (error) {
      expect(error).toMatchObject({
        response: {
          code: 'WHATSAPP_PROVIDER_REJECTED',
          providerStatus: 401,
          providerErrorCode: 190,
          providerErrorSubcode: 460,
        },
      });
      expect(JSON.stringify(error)).not.toContain('Sensitive provider response');
      expect(JSON.stringify(error)).not.toContain('test-access-token-never-log');
    }
  });
});
