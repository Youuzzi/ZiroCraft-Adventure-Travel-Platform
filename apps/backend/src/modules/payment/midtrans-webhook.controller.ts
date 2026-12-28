import { Body, Controller, Header, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { auditRequestContext } from '../../common/request-context.js';
import type { ApiRequest } from '../../common/request-context.js';
import { PaymentAttemptService } from './payment-attempt.service.js';
import type { MidtransNotification } from './midtrans.service.js';

@Controller('public/payments/midtrans')
export class MidtransWebhookController {
  constructor(private readonly attempts: PaymentAttemptService) {}

  @Post('notifications')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async notify(@Body() body: Record<string, unknown>, @Req() request: ApiRequest) {
    const context = auditRequestContext(request);
    const result = await this.attempts.handleNotification(
      body as MidtransNotification,
      request.requestId,
      context.sourceIp,
    );
    return { data: result, meta: { requestId: request.requestId } };
  }
}
