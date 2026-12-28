import {
  Body,
  Controller,
  Get,
  Headers,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CreateRefundPayoutExceptionDto } from './dto/create-refund-payout-exception.dto.js';
import { CreateRefundPayoutExceptionProofIntentDto } from './dto/create-refund-payout-exception-proof-intent.dto.js';
import { DecideRefundPayoutExceptionDto } from './dto/decide-refund-payout-exception.dto.js';
import { RejectRefundPayoutExceptionDto } from './dto/reject-refund-payout-exception.dto.js';
import { RefundPayoutExceptionsService } from './refund-payout-exceptions.service.js';

@Controller('admin/refunds/:refundId/payout-exceptions')
@UseGuards(SessionAuthGuard, PermissionsGuard, StepUpGuard)
export class RefundPayoutExceptionsController {
  constructor(private readonly exceptions: RefundPayoutExceptionsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('payment.refund.payout.exception.read')
  list(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.exceptions.list(
      refundId,
      Number(limit ?? 50),
      Number(offset ?? 0),
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post()
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout.exception.manage')
  @RequireStepUp(300)
  create(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() body: CreateRefundPayoutExceptionDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.exceptions.create(refundId, body, key, user.userId, auditRequestContext(request));
  }

  @Post(':exceptionId/proof-upload-intents')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('payment.refund.payout.exception.manage')
  @RequireStepUp(300)
  createProofUploadIntent(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Body() body: CreateRefundPayoutExceptionProofIntentDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.exceptions.createProofUploadIntent(
      refundId,
      exceptionId,
      body,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post(':exceptionId/proof-upload-intents/:uploadIntentId/complete')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('payment.refund.payout.exception.manage')
  @RequireStepUp(300)
  completeProofUpload(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Param('uploadIntentId', ParseUUIDPipe) uploadIntentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.exceptions.completeProofUpload(
      refundId,
      exceptionId,
      uploadIntentId,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post(':exceptionId/verify')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout.exception.manage')
  @RequireStepUp(300)
  verify(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Body() body: DecideRefundPayoutExceptionDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.exceptions.decide(
      refundId,
      exceptionId,
      'VERIFIED',
      body,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post(':exceptionId/reject')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout.exception.manage')
  @RequireStepUp(300)
  reject(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Body() body: RejectRefundPayoutExceptionDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.exceptions.decide(
      refundId,
      exceptionId,
      'REJECTED',
      body,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Get(':exceptionId/proof')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('payment.refund.payout.exception.proof.read')
  @RequireStepUp(300)
  proof(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Query('reason') reason: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.exceptions.proof(
      refundId,
      exceptionId,
      reason,
      user.userId,
      auditRequestContext(request),
    );
  }
}
