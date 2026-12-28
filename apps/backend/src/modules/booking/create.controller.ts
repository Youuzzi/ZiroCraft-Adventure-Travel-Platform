import {
  Body,
  Controller,
  ForbiddenException,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { auditRequestContext } from '../../common/request-context.js';
import type { ApiRequest } from '../../common/request-context.js';
import { RateLimitService } from '../identity-access/security/rate-limit.service.js';
import { CsrfTokenService } from '../identity-access/security/csrf-token.service.js';
import { PublicAccessGrantService } from '../public-access/public-access-grant.service.js';
import { checkoutContextCookieName, readCheckoutContextToken } from './checkout-context.dto.js';
import { CreateBookingDto } from './create.dto.js';
import { CreateBookingService } from './create.service.js';

@Controller('public/bookings')
export class CreateBookingController {
  constructor(
    private readonly bookings: CreateBookingService,
    private readonly rateLimit: RateLimitService,
    private readonly csrf: CsrfTokenService,
    private readonly publicAccess: PublicAccessGrantService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  async create(
    @Body() body: CreateBookingDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Headers('x-csrf-token') csrfToken: string | undefined,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.csrf.assertConfigured();
    const checkoutToken = readCheckoutContextToken(request.headers.cookie);
    if (
      !checkoutToken ||
      !this.csrf.verifyForCookie(checkoutContextCookieName(), checkoutToken, csrfToken)
    ) {
      throw new ForbiddenException({ code: 'CHECKOUT_CSRF_INVALID' });
    }
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'PUBLIC_BOOKING_CREATE',
      context.sourceIp ?? 'unknown',
      context.sourceIp,
      response,
      context.requestId,
    );
    const result = await this.bookings.create(body, idempotencyKey, checkoutToken, request);
    response.setHeader('Set-Cookie', result.accessCookie);
    const bookingReference = String(result.data.bookingReference);
    const bookingCsrfToken = this.csrf.createForCookie(
      this.publicAccess.bookingCookieName(bookingReference),
      result.accessToken,
    );
    return {
      data: result.data,
      meta: { requestId: request.requestId, csrfToken: bookingCsrfToken },
    };
  }
}
