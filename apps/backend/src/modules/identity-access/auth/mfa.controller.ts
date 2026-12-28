import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { auditRequestContext } from '../../../common/request-context.js';
import type { ApiRequest } from '../../../common/request-context.js';
import { CurrentUser } from './current-user.decorator.js';
import type { AuthenticatedUser } from './auth.types.js';
import { MfaService } from './mfa.service.js';
import { MfaCodeDto, MfaEnrollmentVerifyDto, MfaRecoveryCodeDto } from './mfa.dto.js';
import { buildSessionCookie, readSessionToken } from './session-cookie.js';
import { SessionAuthGuard } from './session-auth.guard.js';
import { RateLimitService } from '../security/rate-limit.service.js';
import { CsrfGuard } from '../security/csrf.guard.js';
import { CsrfTokenService } from '../security/csrf-token.service.js';
import { StepUpGuard } from '../authorization/step-up.guard.js';
import { RequireStepUp } from '../authorization/step-up.decorator.js';

@Controller('auth')
export class MfaController {
  constructor(
    private readonly mfa: MfaService,
    private readonly rateLimit: RateLimitService,
    private readonly csrf: CsrfTokenService,
  ) {}

  @Post('mfa/enroll')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard)
  async startEnrollment(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ credentialId: string; secret: string; otpauthUrl: string }> {
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'MFA_ENROLL_START',
      user.userId,
      context.sourceIp,
      response,
      context.requestId,
    );
    return this.mfa.startEnrollment(user, context);
  }

  @Post('mfa/enroll/verify')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard)
  async confirmEnrollment(
    @Body() body: MfaEnrollmentVerifyDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ recoveryCodes: string[] }> {
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'MFA_ENROLL_VERIFY',
      user.userId,
      context.sourceIp,
      response,
      context.requestId,
    );
    return this.mfa.confirmEnrollment(user, body.credentialId, body.code, context);
  }

  @Post('mfa/verify')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  @HttpCode(HttpStatus.OK)
  async verifyLoginChallenge(
    @Body() body: MfaCodeDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: 'ok'; csrfToken: string }> {
    const token = readSessionToken(request.headers.cookie);
    const context = auditRequestContext(request);
    await this.rateLimit.consumeChallenge(
      'MFA_TOTP_LOGIN',
      token,
      context.sourceIp,
      response,
      context.requestId,
    );
    const session = await this.mfa.verifyLoginChallenge(token, body.code, context);
    const maxAge = Math.max(0, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000));
    response.setHeader('Set-Cookie', buildSessionCookie(session.token, maxAge));
    return { status: 'ok', csrfToken: this.csrf.create(session.token) };
  }

  @Post('mfa/recovery')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  @HttpCode(HttpStatus.OK)
  async verifyRecoveryCode(
    @Body() body: MfaRecoveryCodeDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: 'ok'; csrfToken: string }> {
    const token = readSessionToken(request.headers.cookie);
    const context = auditRequestContext(request);
    await this.rateLimit.consumeChallenge(
      'MFA_RECOVERY',
      token,
      context.sourceIp,
      response,
      context.requestId,
    );
    const session = await this.mfa.verifyRecoveryCode(token, body.code, context);
    const maxAge = Math.max(0, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000));
    response.setHeader('Set-Cookie', buildSessionCookie(session.token, maxAge));
    return { status: 'ok', csrfToken: this.csrf.create(session.token) };
  }

  @Post('mfa/step-up')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard)
  async verifyStepUp(
    @Body() body: MfaCodeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: 'ok' }> {
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'MFA_STEP_UP',
      user.userId,
      context.sourceIp,
      response,
      context.requestId,
    );
    await this.mfa.verifyStepUp(user, body.code, context);
    return { status: 'ok' };
  }
  @Post('mfa/recovery/rotate')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, StepUpGuard)
  @RequireStepUp(300)
  async rotateRecoveryCodes(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ recoveryCodes: string[] }> {
    const context = auditRequestContext(request);
    await this.rateLimit.consume(
      'MFA_RECOVERY_ROTATE',
      user.userId,
      context.sourceIp,
      response,
      context.requestId,
    );
    return this.mfa.rotateRecoveryCodes(user, context);
  }
}
