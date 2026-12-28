import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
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
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { ClosePaymentExceptionDto } from './dto/close-payment-exception.dto.js';
import { CreateReturnPayoutAttemptDto } from './dto/create-return-payout-attempt.dto.js';
import { CreateReturnPayoutProofIntentDto } from './dto/create-return-payout-proof-intent.dto.js';
import { FailReturnPayoutAttemptDto } from './dto/fail-return-payout-attempt.dto.js';
import { MarkReturnPayoutUnknownDto } from './dto/mark-return-payout-unknown.dto.js';
import { SucceedReturnPayoutAttemptDto } from './dto/succeed-return-payout-attempt.dto.js';
import { PaymentExceptionsService } from './payment-exceptions.service.js';

@Controller('admin')
@UseGuards(SessionAuthGuard, PermissionsGuard, StepUpGuard)
export class PaymentExceptionsController {
  constructor(private readonly paymentExceptions: PaymentExceptionsService) {}

  @Get('payment-exceptions')
  @RequirePermissions('payment.exception.read')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Query('status') status?: string,
    @Query('providerCode') providerCode?: string,
    @Query('bookingId') bookingId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.paymentExceptions.list(
      {
        status,
        providerCode,
        bookingId,
        from,
        to,
        limit: Number(limit ?? 50),
        offset: Number(offset ?? 0),
      },
      user.userId,
      auditRequestContext(request),
    );
  }

  @Get('payment-exceptions/:exceptionId')
  @RequirePermissions('payment.exception.read')
  detail(
    @Param('exceptionId', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.detail(id, user.userId, auditRequestContext(request));
  }

  @Post('payment-exceptions/:exceptionId/return-payout-attempts')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.exception.resolve')
  @RequireStepUp(300)
  createReturnAttempt(
    @Param('exceptionId', ParseUUIDPipe) id: string,
    @Body() body: CreateReturnPayoutAttemptDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.createReturnAttempt(
      id,
      body.intendedAmount,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('payment-exception-return-payout-attempts/:attemptId/proof-upload-intents')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.exception.resolve')
  @RequireStepUp(300)
  createReturnProofUploadIntent(
    @Param('attemptId', ParseUUIDPipe) id: string,
    @Body() body: CreateReturnPayoutProofIntentDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.createReturnAttemptProofUploadIntent(
      id,
      body,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post(
    'payment-exception-return-payout-attempts/:attemptId/proof-upload-intents/:uploadIntentId/complete',
  )
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.exception.resolve')
  @RequireStepUp(300)
  completeReturnProofUpload(
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Param('uploadIntentId', ParseUUIDPipe) uploadIntentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.completeReturnAttemptProofUpload(
      attemptId,
      uploadIntentId,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('payment-exception-return-payout-attempts/:attemptId/unknown')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.exception.resolve')
  @RequireStepUp(300)
  markAttemptUnknown(
    @Param('attemptId', ParseUUIDPipe) id: string,
    @Body() body: MarkReturnPayoutUnknownDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.markAttemptUnknown(
      id,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('payment-exception-return-payout-attempts/:attemptId/fail')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.exception.resolve')
  @RequireStepUp(300)
  failAttempt(
    @Param('attemptId', ParseUUIDPipe) id: string,
    @Body() body: FailReturnPayoutAttemptDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.failAttempt(
      id,
      body.failureCode,
      body.failureReason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('payment-exception-return-payout-attempts/:attemptId/succeed')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.exception.resolve')
  @RequireStepUp(300)
  succeedAttempt(
    @Param('attemptId', ParseUUIDPipe) id: string,
    @Body() body: SucceedReturnPayoutAttemptDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.succeedAttempt(
      id,
      body,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('payment-exceptions/:exceptionId/resolutions')
  @UseGuards(CsrfGuard)
  @RequirePermissions('payment.exception.resolve')
  @RequireStepUp(300)
  close(
    @Param('exceptionId', ParseUUIDPipe) id: string,
    @Body() body: ClosePaymentExceptionDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.paymentExceptions.close(
      id,
      body.resolutionCode,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }
}
