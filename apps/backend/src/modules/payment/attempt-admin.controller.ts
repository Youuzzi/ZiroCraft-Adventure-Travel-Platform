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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { readSessionToken } from '../identity-access/auth/session-cookie.js';
import { CsrfTokenService } from '../identity-access/security/csrf-token.service.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { ReconcilePaymentAttemptDto } from './dto/reconcile-payment-attempt.dto.js';
import { PaymentAttemptService } from './payment-attempt.service.js';

@Controller('admin/payments/attempts')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class PaymentAttemptAdminController {
  constructor(
    private readonly attempts: PaymentAttemptService,
    private readonly csrf: CsrfTokenService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.attempt.reconcile')
  async list(
    @Query('q') q: string | undefined,
    @Query('status') status: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const data = await this.attempts.listAttempts({
      ...(q !== undefined ? { q } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(offset !== undefined ? { offset } : {}),
    });
    return { ...data, meta: { ...data.meta, requestId: request.requestId } };
  }

  @Post(':attemptId/reconcile')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.attempt.reconcile')
  async reconcile(
    @Param('attemptId') attemptId: string,
    @Body() body: ReconcilePaymentAttemptDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Headers('x-csrf-token') csrfToken: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const actorUserId = request.auth?.userId;
    if (!actorUserId) throw new ForbiddenException({ code: 'AUTHENTICATED_ACTOR_REQUIRED' });
    this.csrf.assertConfigured();
    const sessionToken = readSessionToken(request.headers.cookie);
    if (!sessionToken || !this.csrf.verify(sessionToken, csrfToken)) {
      throw new ForbiddenException({ code: 'CSRF_TOKEN_INVALID' });
    }
    const context = auditRequestContext(request);
    const data = await this.attempts.reconcileAttempt(
      attemptId,
      body.reason,
      idempotencyKey ?? '',
      actorUserId,
      {
        requestId: context.requestId,
        sourceIp: context.sourceIp ?? null,
        userAgent: context.userAgent ?? null,
      },
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
