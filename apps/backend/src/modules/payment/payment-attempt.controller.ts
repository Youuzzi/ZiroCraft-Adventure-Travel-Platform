import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { auditRequestContext } from '../../common/request-context.js';
import type { ApiRequest } from '../../common/request-context.js';
import { CsrfTokenService } from '../identity-access/security/csrf-token.service.js';
import { RateLimitService } from '../identity-access/security/rate-limit.service.js';
import { PublicAccessGrantService } from '../public-access/public-access-grant.service.js';
import { CreatePaymentAttemptDto } from './dto/create-payment-attempt.dto.js';
import { PaymentAttemptService } from './payment-attempt.service.js';

function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const item of cookieHeader.split(';')) {
    const separator = item.indexOf('=');
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue;
    const value = item.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

@Controller('public/bookings')
export class PaymentAttemptController {
  constructor(
    private readonly attempts: PaymentAttemptService,
    private readonly csrf: CsrfTokenService,
    private readonly rateLimit: RateLimitService,
    private readonly publicAccess: PublicAccessGrantService,
  ) {}

  @Post(':bookingReference/payment-attempts')
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  async create(
    @Param('bookingReference') bookingReference: string,
    @Body() body: CreatePaymentAttemptDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Headers('x-csrf-token') csrfToken: string | undefined,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.csrf.assertConfigured();
    const cookieName = this.publicAccess.bookingCookieName(bookingReference);
    const accessToken = readCookie(request.headers.cookie, cookieName);
    if (!accessToken || !this.csrf.verifyForCookie(cookieName, accessToken, csrfToken)) {
      throw new ForbiddenException({ code: 'BOOKING_ACCESS_CSRF_INVALID' });
    }
    await this.attempts.authorizeBookingAccess(bookingReference, accessToken);
    const auditContext = auditRequestContext(request);
    await this.rateLimit.consume(
      'PUBLIC_PAYMENT_ATTEMPT_CREATE',
      auditContext.sourceIp ?? 'unknown',
      auditContext.sourceIp,
      response,
      auditContext.requestId,
    );
    const requestContext = {
      requestId: auditContext.requestId,
      sourceIp: auditContext.sourceIp ?? null,
      userAgent: auditContext.userAgent ?? null,
    };
    const data = await this.attempts.createAttempt(
      bookingReference,
      body.paymentStage,
      idempotencyKey ?? '',
      requestContext,
      body.participantReference,
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get(':bookingReference/payment-instructions')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  async instructions(
    @Param('bookingReference') bookingReference: string,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const cookieName = this.publicAccess.bookingCookieName(bookingReference);
    const accessToken = readCookie(request.headers.cookie, cookieName);
    if (!accessToken) throw new ForbiddenException({ code: 'BOOKING_ACCESS_REQUIRED' });
    await this.attempts.authorizeBookingAccess(bookingReference, accessToken);
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'PUBLIC_PAYMENT_INSTRUCTIONS_READ',
      context.sourceIp ?? 'unknown',
      context.sourceIp,
      response,
      context.requestId,
    );
    this.csrf.assertConfigured();
    const csrfToken = this.csrf.createForCookie(cookieName, accessToken);
    const data = await this.attempts.getInstructions(bookingReference);
    return { data, meta: { requestId: request.requestId, csrfToken } };
  }
}
