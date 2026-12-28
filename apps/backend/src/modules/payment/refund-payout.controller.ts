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
import { CompleteRefundPayoutAttemptDto } from './dto/complete-refund-payout-attempt.dto.js';
import { CreateRefundPayoutAttemptDto } from './dto/create-refund-payout-attempt.dto.js';
import { CreateRefundPayoutProofIntentDto } from './dto/create-refund-payout-proof-intent.dto.js';
import { MarkRefundPayoutUnknownDto } from './dto/mark-refund-payout-unknown.dto.js';
import { RefundPayoutService } from './refund-payout.service.js';

@Controller('admin/refunds')
@UseGuards(SessionAuthGuard, PermissionsGuard, StepUpGuard)
export class RefundPayoutController {
  constructor(private readonly payouts: RefundPayoutService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('payment.refund.read')
  list(
    @Query('status') status: string | undefined,
    @Query('q') q: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .listRefunds(
        {
          ...(status !== undefined ? { status } : {}),
          ...(q !== undefined ? { q } : {}),
          ...(limit !== undefined ? { limit: Number(limit) } : {}),
          ...(offset !== undefined ? { offset: Number(offset) } : {}),
        },
        user.userId,
        auditRequestContext(request),
      )
      .then((result) => ({ ...result, meta: { ...result.meta, requestId: request.requestId } }));
  }

  @Get(':refundId/payout-attempts')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('payment.refund.read')
  listAttempts(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .listAttempts(refundId, user.userId, auditRequestContext(request))
      .then((result) => ({ data: result.data, meta: { requestId: request.requestId } }));
  }

  @Post(':refundId/payout-attempts')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout')
  @RequireStepUp(300)
  createAttempt(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() body: CreateRefundPayoutAttemptDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .createAttempt(refundId, body, key, user.userId, auditRequestContext(request))
      .then((data) => ({ data, meta: { requestId: request.requestId } }));
  }

  @Post(':refundId/payout-attempts/:attemptId/proof-upload-intents')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout')
  @RequireStepUp(300)
  createProofUploadIntent(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() body: CreateRefundPayoutProofIntentDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .createProofUploadIntent(
        refundId,
        attemptId,
        body,
        key,
        user.userId,
        auditRequestContext(request),
      )
      .then((data) => ({ data, meta: { requestId: request.requestId } }));
  }

  @Post(':refundId/payout-attempts/:attemptId/proof-upload-intents/:uploadIntentId/complete')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout')
  @RequireStepUp(300)
  completeProofUpload(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Param('uploadIntentId', ParseUUIDPipe) uploadIntentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .completeProofUpload(
        refundId,
        attemptId,
        uploadIntentId,
        user.userId,
        auditRequestContext(request),
      )
      .then((data) => ({ data, meta: { requestId: request.requestId } }));
  }

  @Post(':refundId/payout-attempts/:attemptId/mark-unknown')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout')
  @RequireStepUp(300)
  markUnknown(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() body: MarkRefundPayoutUnknownDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .markUnknown(refundId, attemptId, body, key, user.userId, auditRequestContext(request))
      .then((data) => ({ data, meta: { requestId: request.requestId } }));
  }

  @Post(':refundId/payout-attempts/:attemptId/complete')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.refund.payout')
  @RequireStepUp(300)
  completeAttempt(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() body: CompleteRefundPayoutAttemptDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .completeAttempt(refundId, attemptId, body, key, user.userId, auditRequestContext(request))
      .then((data) => ({ data, meta: { requestId: request.requestId } }));
  }

  @Get(':refundId/payouts/:payoutId/proof')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('payment.refund.payout.proof.read')
  @RequireStepUp(300)
  proof(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('payoutId', ParseUUIDPipe) payoutId: string,
    @Query('reason') reason: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.payouts
      .proof(refundId, payoutId, reason, user.userId, auditRequestContext(request))
      .then((data) => ({ data, meta: { requestId: request.requestId } }));
  }
}
