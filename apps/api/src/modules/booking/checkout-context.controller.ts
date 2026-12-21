import {
  Body,
  Controller,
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
import { CreateCheckoutContextDto } from './checkout-context.dto.js';
import { CheckoutContextService } from './checkout-context.service.js';
import { BookingPriceCalculator } from './booking-price-calculator.js';

@Controller('public/checkout/contexts')
export class CheckoutContextController {
  constructor(
    private readonly contexts: CheckoutContextService,
    private readonly rateLimit: RateLimitService,
    private readonly csrf: CsrfTokenService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  async create(
    @Body() body: CreateCheckoutContextDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    // The global Origin policy protects this bootstrap route; no prior context
    // cookie/CSRF token exists yet.
    this.csrf.assertConfigured();
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'PUBLIC_CHECKOUT_CONTEXT_CREATE',
      context.sourceIp ?? 'unknown',
      context.sourceIp,
      response,
      context.requestId,
    );
    return this.contexts.create(body, idempotencyKey, request, response);
  }
}
