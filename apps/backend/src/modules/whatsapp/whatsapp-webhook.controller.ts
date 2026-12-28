import {
  Controller,
  Get,
  Headers,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UnauthorizedException,
  Body,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { WhatsAppWebhookSecurity } from './whatsapp-webhook.security.js';
import { WhatsAppWebhookService } from './whatsapp-webhook.service.js';

@Controller('public/whatsapp')
export class WhatsAppWebhookController {
  constructor(
    private readonly security: WhatsAppWebhookSecurity,
    private readonly webhook: WhatsAppWebhookService,
  ) {}

  @Get('webhook')
  @Header('Cache-Control', 'no-store')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  verify(@Query() query: Record<string, string | undefined>): string {
    const challenge = this.security.verifyChallenge(
      query['hub.mode'],
      query['hub.verify_token'],
      query['hub.challenge'],
    );
    if (challenge === null)
      throw new UnauthorizedException({ code: 'WHATSAPP_WEBHOOK_CHALLENGE_INVALID' });
    return challenge;
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async receive(
    @Body() body: unknown,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Req() request: ApiRequest & { rawBody?: Buffer },
  ) {
    if (!this.security.isValidSignature(request.rawBody, signature)) {
      throw new UnauthorizedException({ code: 'WHATSAPP_WEBHOOK_SIGNATURE_INVALID' });
    }
    const result = await this.webhook.applyDeliveryStatuses(body);
    return { data: result, meta: { requestId: request.requestId } };
  }
}
