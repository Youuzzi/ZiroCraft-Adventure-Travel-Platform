import {
  Body,
  Controller,
  ForbiddenException,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { DecideRefundDto } from './refund-decision.dto.js';
import { RefundDecisionService } from './refund-decision.service.js';

@Controller('admin/refunds')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class RefundDecisionController {
  constructor(private readonly refunds: RefundDecisionService) {}

  @Post(':refundId/decision')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequireStepUp(300)
  @RequirePermissions('payment.refund.approve')
  async decide(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() body: DecideRefundDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const actorUserId = request.auth?.userId;
    if (!actorUserId) throw new ForbiddenException({ code: 'AUTHENTICATED_ACTOR_REQUIRED' });
    const data = await this.refunds.decide(
      refundId,
      body,
      idempotencyKey,
      actorUserId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
