import {
  Body,
  Controller,
  Get,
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
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import type { AuthenticatedUser } from './auth.types.js';
import { LoginDto } from './login.dto.js';
import { buildSessionCookie, clearSessionCookie, readSessionToken } from './session-cookie.js';
import { SessionAuthGuard } from './session-auth.guard.js';
import { RateLimitService } from '../security/rate-limit.service.js';
import { CsrfTokenService } from '../security/csrf-token.service.js';
import { CsrfGuard } from '../security/csrf.guard.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly rateLimit: RateLimitService,
    private readonly csrf: CsrfTokenService,
  ) {}

  @Post('login')
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{
    user: { id: string; email: string; displayName: string };
    expiresAt: string;
    mfaRequired: boolean;
    csrfToken: string;
  }> {
    const context = auditRequestContext(request);
    this.csrf.assertConfigured();
    await this.rateLimit.consume(
      'AUTH_LOGIN',
      body.email,
      context.sourceIp,
      response,
      context.requestId,
    );
    const session = await this.auth.login(body.email, body.password, context);
    const maxAge = Math.max(0, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000));
    response.setHeader('Set-Cookie', buildSessionCookie(session.token, maxAge));
    return {
      user: session.user,
      expiresAt: session.expiresAt.toISOString(),
      mfaRequired: session.mfaRequired,
      csrfToken: this.csrf.create(session.token),
    };
  }

  @Post('logout')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readSessionToken(request.headers.cookie);
    await this.auth.logout(token, auditRequestContext(request));
    response.setHeader('Set-Cookie', clearSessionCookie());
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  @UseGuards(SessionAuthGuard)
  getCurrentUser(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ): {
    user: { id: string; email: string; displayName: string };
    permissions: string[];
    isOwner: boolean;
    mfaEnabled: boolean;
    csrfToken: string;
  } {
    return {
      user: {
        id: user.userId,
        email: user.email,
        displayName: user.displayName,
      },
      permissions: user.permissions,
      isOwner: user.isOwner === true,
      mfaEnabled: user.mfaEnabled,
      csrfToken: this.csrf.create(readSessionToken(request.headers.cookie) ?? ''),
    };
  }
}
