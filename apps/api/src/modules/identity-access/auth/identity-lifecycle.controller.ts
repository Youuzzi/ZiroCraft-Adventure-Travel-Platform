import {
  Body,
  Controller,
  Headers,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ApiRequest } from '../../../common/request-context.js';
import { auditRequestContext } from '../../../common/request-context.js';
import { CurrentUser } from './current-user.decorator.js';
import type { AuthenticatedUser } from './auth.types.js';
import { SessionAuthGuard } from './session-auth.guard.js';
import { PermissionsGuard } from '../authorization/permissions.guard.js';
import { RequirePermissions } from '../authorization/permissions.decorator.js';
import { StepUpGuard } from '../authorization/step-up.guard.js';
import { RequireStepUp } from '../authorization/step-up.decorator.js';
import { RateLimitService } from '../security/rate-limit.service.js';
import { CsrfGuard } from '../security/csrf.guard.js';
import { IdentityLifecycleService } from './identity-lifecycle.service.js';
import {
  AcceptIdentityInvitationDto,
  ConfirmPasswordResetDto,
  CreateIdentityInvitationDto,
  IdentityLifecycleReasonDto,
  RequestPasswordResetDto,
} from './identity-lifecycle.dto.js';

@Controller()
export class IdentityLifecycleController {
  constructor(
    private readonly lifecycle: IdentityLifecycleService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Post('admin/users/invitations')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.user.invite')
  @RequireStepUp(300)
  async createInvitation(
    @Body() body: CreateIdentityInvitationDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const context = auditRequestContext(request);
    await this.rateLimit.consume('IDENTITY_INVITATION_CREATE', body.email, context.sourceIp, response, context.requestId);
    return this.lifecycle.createInvitation(body, key, user.userId, context);
  }

  @Post('admin/users/:userId/invitations/resend')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.user.invite')
  @RequireStepUp(300)
  async resendInvitation(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const context = auditRequestContext(request);
    await this.rateLimit.consume('IDENTITY_INVITATION_RESEND', userId, context.sourceIp, response, context.requestId);
    return this.lifecycle.resendInvitation(userId, body.reason, key, user.userId, context);
  }

  @Post('admin/users/:userId/invitations/revoke')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.user.invite')
  @RequireStepUp(300)
  async revokeInvitation(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const context = auditRequestContext(request);
    await this.rateLimit.consume('IDENTITY_INVITATION_REVOKE', userId, context.sourceIp, response, context.requestId);
    return this.lifecycle.revokeInvitation(userId, body.reason, key, user.userId, context);
  }

  @Post('auth/invitations/accept')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  async acceptInvitation(
    @Body() body: AcceptIdentityInvitationDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const context = auditRequestContext(request);
    await this.rateLimit.consume('IDENTITY_INVITATION_ACCEPT', body.token, context.sourceIp, response, context.requestId);
    return this.lifecycle.acceptInvitation(body.token, body.password, context);
  }

  @Post('auth/password/reset/request')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(
    @Body() body: RequestPasswordResetDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const context = auditRequestContext(request);
    await this.rateLimit.consume('PASSWORD_RESET_REQUEST', body.email, context.sourceIp, response, context.requestId);
    return this.lifecycle.requestPasswordReset(body.email, context);
  }

  @Post('auth/password/reset/confirm')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  async confirmPasswordReset(
    @Body() body: ConfirmPasswordResetDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const context = auditRequestContext(request);
    await this.rateLimit.consume('PASSWORD_RESET_CONFIRM', body.token, context.sourceIp, response, context.requestId);
    return this.lifecycle.confirmPasswordReset(body.token, body.newPassword, context);
  }
}
