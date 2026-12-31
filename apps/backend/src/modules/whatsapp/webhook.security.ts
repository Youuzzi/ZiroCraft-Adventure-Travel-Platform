import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';

@Injectable()
export class WhatsAppWebhookSecurity {
  verifyChallenge(
    mode: string | undefined,
    token: string | undefined,
    challenge: string | undefined,
  ): string | null {
    const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
    if (
      mode !== 'subscribe' ||
      !expected ||
      expected.length > 512 ||
      !token ||
      token.length > 512 ||
      !challenge ||
      challenge.length > 2_048
    ) {
      return null;
    }

    const supplied = Buffer.from(token, 'utf8');
    const configured = Buffer.from(expected, 'utf8');
    if (supplied.length !== configured.length || !timingSafeEqual(supplied, configured)) {
      return null;
    }
    return challenge;
  }

  isValidSignature(rawBody: Buffer | undefined, signatureHeader: string | undefined): boolean {
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
    if (
      !rawBody ||
      rawBody.length === 0 ||
      rawBody.length > 1_048_576 ||
      !appSecret ||
      appSecret.length > 512 ||
      !signatureHeader ||
      !/^sha256=[a-f0-9]{64}$/i.test(signatureHeader)
    ) {
      return false;
    }

    const supplied = Buffer.from(signatureHeader.slice('sha256='.length), 'hex');
    const expected = createHmac('sha256', appSecret).update(rawBody).digest();
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  }
}
