import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { auditRequestContext } from '../../../common/request-context.js';
import type { ApiRequest } from '../../../common/request-context.js';
import { CurrentUser } from './current-user.decorator.js';
import type { AuthenticatedUser } from './auth.types.js';
import { MfaService } from './mfa.service.js';
import { MfaCodeDto, MfaEnrollmentVerifyDto, MfaRecoveryCodeDto } from './mfa.dto.js';
import { readSessionToken } from './session-cookie.js';
import { SessionAuthGuard } from './session-auth.guard.js';

@Controller('auth')
export class MfaController {
  constructor(private readonly mfa: MfaService) {}

  @Post('mfa/enroll')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  startEnrollment(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ): Promise<{ credentialId: string; secret: string; otpauthUrl: string }> {
    return this.mfa.startEnrollment(user, auditRequestContext(request));
  }

  @Post('mfa/enroll/verify')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  confirmEnrollment(
    @Body() body: MfaEnrollmentVerifyDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ): Promise<{ recoveryCodes: string[] }> {
    return this.mfa.confirmEnrollment(
      user,
      body.credentialId,
      body.code,
      auditRequestContext(request),
    );
  }

  @Post('mfa/verify')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  async verifyLoginChallenge(
    @Body() body: MfaCodeDto,
    @Req() request: ApiRequest,
  ): Promise<{ status: 'ok' }> {
    await this.mfa.verifyLoginChallenge(
      readSessionToken(request.headers.cookie),
      body.code,
      auditRequestContext(request),
    );
    return { status: 'ok' };
  }

  @Post('mfa/recovery')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  async verifyRecoveryCode(
    @Body() body: MfaRecoveryCodeDto,
    @Req() request: ApiRequest,
  ): Promise<{ status: 'ok' }> {
    await this.mfa.verifyRecoveryCode(
      readSessionToken(request.headers.cookie),
      body.code,
      auditRequestContext(request),
    );
    return { status: 'ok' };
  }

  @Post('mfa/step-up')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  async verifyStepUp(
    @Body() body: MfaCodeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ): Promise<{ status: 'ok' }> {
    await this.mfa.verifyStepUp(user, body.code, auditRequestContext(request));
    return { status: 'ok' };
  }
}
