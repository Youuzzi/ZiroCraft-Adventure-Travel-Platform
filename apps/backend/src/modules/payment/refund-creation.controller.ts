import {
  Body,
  Controller,
  ForbiddenException,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { CreateParticipantRefundDto } from './refund-creation.dto.js';
import { RefundCreationService } from './refund-creation.service.js';

@Controller('admin/bookings/:bookingId/refunds')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class RefundCreationController {
  constructor(private readonly refunds: RefundCreationService) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.create')
  async create(
    @Param('bookingId') bookingId: string,
    @Body() body: CreateParticipantRefundDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const actorUserId = request.auth?.userId;
    if (!actorUserId) throw new ForbiddenException({ code: 'AUTHENTICATED_ACTOR_REQUIRED' });
    const data = await this.refunds.createParticipantRefund(
      bookingId,
      body,
      idempotencyKey,
      actorUserId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
