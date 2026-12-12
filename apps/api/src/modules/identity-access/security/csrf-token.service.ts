import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { sessionCookieName } from '../auth/session-cookie.js';

@Injectable()
export class CsrfTokenService implements OnModuleInit {
  onModuleInit(): void {
    if (process.env.NODE_ENV === 'production') this.assertConfigured();
  }

  assertConfigured(): void {
    this.key();
  }

  create(sessionToken: string): string {
    return createHmac('sha256', this.key())
      .update(sessionCookieName())
      .update(':')
      .update(sessionToken)
      .digest('base64url');
  }

  verify(sessionToken: string, suppliedToken: string | undefined): boolean {
    if (!suppliedToken || suppliedToken.length > 128 || !/^[A-Za-z0-9_-]{40,100}$/.test(suppliedToken)) {
      return false;
    }
    const expected = Buffer.from(this.create(sessionToken), 'base64url');
    const supplied = Buffer.from(suppliedToken, 'base64url');
    return expected.length === supplied.length && timingSafeEqual(expected, supplied);
  }

  private key(): Buffer {
    const encoded = process.env.CSRF_HMAC_KEY;
    if (!encoded) throw new Error('CSRF_HMAC_KEY must be configured');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32) throw new Error('CSRF_HMAC_KEY must be a base64-encoded 32-byte key');
    return key;
  }
}
