import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';

type MidtransEnvironment = 'sandbox' | 'production';

export type MidtransSnapTransaction = { orderId: string; amount: string };
export type MidtransSnapResult = { token: string; redirectUrl: string };
export type MidtransTransactionStatus = {
  order_id: string;
  transaction_id: string;
  transaction_status: string;
  status_code: string;
  gross_amount: string;
  currency?: string;
  fraud_status?: string;
  transaction_time?: string;
  settlement_time?: string;
  expiry_time?: string;
  payment_type?: string;
};
export type MidtransNotification = {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
  merchant_id?: unknown;
};

@Injectable()
export class MidtransService {
  async createSnapTransaction(input: MidtransSnapTransaction): Promise<MidtransSnapResult> {
    const config = this.getConfig();
    const amount = this.toProviderAmount(input.amount);
    if (!/^[A-Za-z0-9._~-]{1,50}$/.test(input.orderId) || amount === null) {
      throw new BadRequestException({ code: 'MIDTRANS_REQUEST_INVALID' });
    }

    let response: Response;
    try {
      response = await fetch(this.snapEndpoint(config.environment), {
        method: 'POST',
        headers: this.headers(config.serverKey),
        body: JSON.stringify({
          transaction_details: { order_id: input.orderId, gross_amount: amount },
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      // The provider may have accepted the request before the connection failed.
      // The caller must retain the attempt as UNKNOWN and reconcile by order_id.
      throw new ServiceUnavailableException({ code: 'MIDTRANS_CREATE_OUTCOME_UNKNOWN' });
    }

    if (!response.ok) {
      // Do not expose provider response bodies or credentials to callers/logs.
      throw new ServiceUnavailableException({
        code: 'MIDTRANS_CREATE_OUTCOME_UNKNOWN',
        providerStatus: response.status,
      });
    }

    const payload: unknown = await response.json().catch(() => null);
    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof (payload as Record<string, unknown>).token !== 'string' ||
      typeof (payload as Record<string, unknown>).redirect_url !== 'string'
    ) {
      throw new ServiceUnavailableException({ code: 'MIDTRANS_CREATE_RESPONSE_INVALID' });
    }
    const result = payload as Record<string, unknown>;
    const token = result.token as string;
    let redirectUrl: URL;
    try {
      redirectUrl = new URL(result.redirect_url as string);
    } catch {
      throw new ServiceUnavailableException({ code: 'MIDTRANS_CREATE_RESPONSE_INVALID' });
    }
    const expectedOrigin =
      config.environment === 'production'
        ? 'https://app.midtrans.com'
        : 'https://app.sandbox.midtrans.com';
    if (
      redirectUrl.origin !== expectedOrigin ||
      !redirectUrl.pathname.startsWith('/snap/v2/vtweb/') ||
      redirectUrl.username ||
      redirectUrl.password
    ) {
      throw new ServiceUnavailableException({ code: 'MIDTRANS_CREATE_RESPONSE_INVALID' });
    }
    return { token, redirectUrl: redirectUrl.toString() };
  }

  async getTransactionStatus(orderId: string): Promise<MidtransTransactionStatus | null> {
    const config = this.getConfig();
    if (!/^[A-Za-z0-9._~-]{1,50}$/.test(orderId)) {
      throw new BadRequestException({ code: 'MIDTRANS_ORDER_REFERENCE_INVALID' });
    }

    let response: Response;
    try {
      response = await fetch(this.statusEndpoint(config.environment, orderId), {
        method: 'GET',
        headers: this.headers(config.serverKey),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ServiceUnavailableException({ code: 'MIDTRANS_STATUS_UNAVAILABLE' });
    }

    // Snap may have no Core API status until the customer selects a payment method.
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new ServiceUnavailableException({ code: 'MIDTRANS_STATUS_UNAVAILABLE' });
    }

    const payload: unknown = await response.json().catch(() => null);
    // Midtrans Sandbox may wrap the documented not-found status in an HTTP 200
    // error envelope for a Snap order with no selected payment method.
    if (payload && typeof payload === 'object') {
      const body = payload as Record<string, unknown>;
      const allowedErrorKeys = new Set(['status_code', 'status_message', 'id']);
      const keys = Object.keys(body);
      if (
        body.status_code === '404' &&
        body.status_message === 'The requested resource is not found' &&
        keys.every((key) => allowedErrorKeys.has(key)) &&
        (!('id' in body) || typeof body.id === 'string')
      ) {
        return null;
      }
    }
    if (!this.isTransactionStatus(payload) || payload.order_id !== orderId) {
      throw new BadGatewayException({ code: 'MIDTRANS_STATUS_RESPONSE_INVALID' });
    }
    return payload;
  }

  verifyNotificationSignature(notification: MidtransNotification): boolean {
    const signatureSecret = process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
    const merchantId = process.env.MIDTRANS_MERCHANT_ID;
    if (!signatureSecret || !merchantId) {
      throw new ServiceUnavailableException({ code: 'MIDTRANS_WEBHOOK_NOT_CONFIGURED' });
    }
    if (
      typeof notification.order_id !== 'string' ||
      typeof notification.status_code !== 'string' ||
      typeof notification.gross_amount !== 'string' ||
      typeof notification.signature_key !== 'string' ||
      notification.merchant_id !== merchantId
    )
      return false;

    const expected = createHash('sha512')
      .update(
        notification.order_id +
          notification.status_code +
          notification.gross_amount +
          signatureSecret,
        'utf8',
      )
      .digest();
    if (!/^[a-f0-9]{128}$/i.test(notification.signature_key)) return false;
    const received = Buffer.from(notification.signature_key, 'hex');
    return received.length === expected.length && timingSafeEqual(received, expected);
  }

  private getConfig(): { environment: MidtransEnvironment; serverKey: string } {
    const environment = process.env.MIDTRANS_ENVIRONMENT;
    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if ((environment !== 'sandbox' && environment !== 'production') || !serverKey?.trim())
      throw new ServiceUnavailableException({ code: 'MIDTRANS_SERVER_NOT_CONFIGURED' });
    return { environment, serverKey };
  }

  private headers(serverKey: string): HeadersInit {
    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + Buffer.from(serverKey + ':', 'utf8').toString('base64'),
    };
  }

  private snapEndpoint(environment: MidtransEnvironment): string {
    return environment === 'production'
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
  }

  private statusEndpoint(environment: MidtransEnvironment, orderId: string): string {
    const host =
      environment === 'production'
        ? 'https://api.midtrans.com'
        : 'https://api.sandbox.midtrans.com';
    return host + '/v2/' + encodeURIComponent(orderId) + '/status';
  }

  private toProviderAmount(value: string): number | null {
    if (typeof value !== 'string' || !/^[1-9][0-9]*(?:\.00)?$/.test(value)) return null;
    const integer = BigInt(value.replace(/\.00$/, ''));
    if (integer > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return Number(integer);
  }

  private isTransactionStatus(value: unknown): value is MidtransTransactionStatus {
    if (!value || typeof value !== 'object') return false;
    const row = value as Record<string, unknown>;
    return (
      typeof row.order_id === 'string' &&
      typeof row.transaction_id === 'string' &&
      typeof row.transaction_status === 'string' &&
      typeof row.status_code === 'string' &&
      typeof row.gross_amount === 'string' &&
      (row.currency === undefined || typeof row.currency === 'string') &&
      (row.fraud_status === undefined || typeof row.fraud_status === 'string')
    );
  }
}
