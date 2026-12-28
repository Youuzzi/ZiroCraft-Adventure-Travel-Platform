import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WhatsAppWebhookSecurity } from '../../../../src/modules/whatsapp/whatsapp-webhook.security.js';

describe('WhatsAppWebhookSecurity', () => {
  const previousSecret = process.env.WHATSAPP_APP_SECRET;
  const previousVerifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  beforeEach(() => {
    process.env.WHATSAPP_APP_SECRET = 'test-app-secret';
    process.env.WHATSAPP_VERIFY_TOKEN = 'test-verify-token';
  });

  afterEach(() => {
    if (previousSecret === undefined) delete process.env.WHATSAPP_APP_SECRET;
    else process.env.WHATSAPP_APP_SECRET = previousSecret;
    if (previousVerifyToken === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN;
    else process.env.WHATSAPP_VERIFY_TOKEN = previousVerifyToken;
  });

  it('accepts only the configured subscription challenge', () => {
    const security = new WhatsAppWebhookSecurity();
    expect(security.verifyChallenge('subscribe', 'test-verify-token', 'challenge-123')).toBe(
      'challenge-123',
    );
    expect(security.verifyChallenge('subscribe', 'wrong-token', 'challenge-123')).toBeNull();
    expect(
      security.verifyChallenge('unsubscribe', 'test-verify-token', 'challenge-123'),
    ).toBeNull();
    expect(security.verifyChallenge('subscribe', 'test-verify-token', undefined)).toBeNull();
  });

  it('validates the exact raw-body HMAC signature', () => {
    const security = new WhatsAppWebhookSecurity();
    const body = Buffer.from('{"entry":[{"id":"business"}]}');
    const signature = createHmac('sha256', 'test-app-secret').update(body).digest('hex');
    expect(security.isValidSignature(body, `sha256=${signature}`)).toBe(true);
    expect(security.isValidSignature(Buffer.from('{"entry":[]}'), `sha256=${signature}`)).toBe(
      false,
    );
    expect(security.isValidSignature(body, 'sha1=invalid')).toBe(false);
    expect(security.isValidSignature(undefined, `sha256=${signature}`)).toBe(false);
  });

  it('fails closed when app secret or verify token is missing', () => {
    const security = new WhatsAppWebhookSecurity();
    delete process.env.WHATSAPP_APP_SECRET;
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    expect(security.isValidSignature(Buffer.from('body'), 'sha256=' + 'a'.repeat(64))).toBe(false);
    expect(security.verifyChallenge('subscribe', 'test-verify-token', 'challenge')).toBeNull();
  });

  it('rejects oversized bodies and malformed signatures', () => {
    const security = new WhatsAppWebhookSecurity();
    expect(security.isValidSignature(Buffer.alloc(1_048_577), 'sha256=' + 'a'.repeat(64))).toBe(
      false,
    );
    expect(security.isValidSignature(Buffer.from('body'), 'sha256=xyz')).toBe(false);
  });
});
