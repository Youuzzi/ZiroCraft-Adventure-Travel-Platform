import { Controller, ForbiddenException, Get, Header, Param, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { auditRequestContext } from '../../common/request-context.js';
import type { ApiRequest } from '../../common/request-context.js';
import { RateLimitService } from '../identity-access/security/rate-limit.service.js';
import { PublicAccessGrantService } from '../public-access/grant.service.js';
import { BookingPublicReadService } from './public-read.service.js';

function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  let found = false;
  let token: string | undefined;
  for (const segment of cookieHeader.split(';')) {
    const separator = segment.indexOf('=');
    if (separator < 0 || segment.slice(0, separator).trim() !== name) continue;
    if (found) return undefined;
    found = true;
    try {
      token = decodeURIComponent(segment.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  if (
    !token ||
    !/^[A-Za-z0-9_-]{43}$/.test(token) ||
    Buffer.from(token, 'base64url').length !== 32
  ) {
    return undefined;
  }
  return token;
}

@Controller('public/bookings')
export class BookingPublicReadController {
  constructor(
    private readonly bookings: BookingPublicReadService,
    private readonly publicAccess: PublicAccessGrantService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Get(':bookingReference/summary')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  async summary(
    @Param('bookingReference') bookingReference: string,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'PUBLIC_BOOKING_SUMMARY_READ',
      context.sourceIp ?? 'unknown',
      context.sourceIp,
      response,
      context.requestId,
    );
    const cookieName = this.publicAccess.bookingCookieName(bookingReference);
    const token = readCookie(request.headers.cookie, cookieName);
    if (!token) throw new ForbiddenException({ code: 'BOOKING_ACCESS_REQUIRED' });
    const result = await this.bookings.summary(bookingReference, token);
    return { ...result, meta: { requestId: context.requestId } };
  }
}
