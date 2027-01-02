import {
  Body,
  Get,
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
import type { AuthenticatedUser } from './types.js';
import { clearSessionCookie } from './session-cookie.js';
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
  ChangeIdentityPasswordDto,
  IdentityRoleAssignmentDto,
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

  @Get('admin/users')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('identity.permission.read')
  async listAdminUsers() {
    return { data: await this.lifecycle.listAdminUsers() };
  }

  @Get('admin/permissions')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('identity.permission.read')
  async getPermissionCatalog() {
    return this.lifecycle.getPermissionCatalog();
  }

  @Get('admin/users/:userId/permissions')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('identity.permission.read')
  async getUserPermissionAssignments(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.lifecycle.getUserPermissionAssignments(userId);
  }

  @Post('admin/users/:userId/permissions/:permissionCode/grant')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.permission.manage')
  @RequireStepUp(300)
  async grantUserPermission(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('permissionCode') permissionCode: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.grantUserPermission(
      userId,
      permissionCode,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('admin/users/:userId/permissions/:permissionCode/revoke')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.permission.manage')
  @RequireStepUp(300)
  async revokeUserPermission(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('permissionCode') permissionCode: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.revokeUserPermission(
      userId,
      permissionCode,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Get('admin/roles')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('identity.role.read')
  async getRoleCatalog() {
    return this.lifecycle.getRoleCatalog();
  }

  @Get('admin/users/:userId/roles')
  @Header('Cache-Control', 'no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('identity.role.read')
  async getUserRoleAssignments(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.lifecycle.getUserRoleAssignments(userId);
  }

  @Post('admin/users/:userId/roles/:roleCode/grant')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.role.manage')
  @RequireStepUp(300)
  async grantRole(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('roleCode') roleCode: string,
    @Body() body: IdentityRoleAssignmentDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.grantRole(
      userId,
      roleCode,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('admin/users/:userId/roles/:roleCode/revoke')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.role.manage')
  @RequireStepUp(300)
  async revokeRole(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('roleCode') roleCode: string,
    @Body() body: IdentityRoleAssignmentDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.revokeRole(
      userId,
      roleCode,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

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
    await this.rateLimit.consume(
      'IDENTITY_INVITATION_CREATE',
      body.email,
      context.sourceIp,
      response,
      context.requestId,
    );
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
    await this.rateLimit.consume(
      'IDENTITY_INVITATION_RESEND',
      userId,
      context.sourceIp,
      response,
      context.requestId,
    );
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
    await this.rateLimit.consume(
      'IDENTITY_INVITATION_REVOKE',
      userId,
      context.sourceIp,
      response,
      context.requestId,
    );
    return this.lifecycle.revokeInvitation(userId, body.reason, key, user.userId, context);
  }

  @Post('admin/users/:userId/suspend')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.user.manage')
  @RequireStepUp(300)
  async suspendUser(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.suspendUser(
      userId,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('admin/users/:userId/disable')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.user.manage')
  @RequireStepUp(300)
  async disableUser(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.disableUser(
      userId,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('admin/users/:userId/reactivate')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.user.manage')
  @RequireStepUp(300)
  async reactivateUser(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.reactivateUser(
      userId,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('admin/users/:userId/sessions/revoke-all')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard, PermissionsGuard, StepUpGuard)
  @RequirePermissions('identity.session.revoke')
  @RequireStepUp(300)
  async revokeAllUserSessions(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: IdentityLifecycleReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.lifecycle.revokeAllUserSessions(
      userId,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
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
    await this.rateLimit.consume(
      'IDENTITY_INVITATION_ACCEPT',
      body.token,
      context.sourceIp,
      response,
      context.requestId,
    );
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
    await this.rateLimit.consume(
      'PASSWORD_RESET_REQUEST',
      body.email,
      context.sourceIp,
      response,
      context.requestId,
    );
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
    await this.rateLimit.consume(
      'PASSWORD_RESET_CONFIRM',
      body.token,
      context.sourceIp,
      response,
      context.requestId,
    );
    return this.lifecycle.confirmPasswordReset(body.token, body.newPassword, context);
  }

  @Post('auth/password/change')
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Cookie, Origin')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard, CsrfGuard)
  async changePassword(
    @Body() body: ChangeIdentityPasswordDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.lifecycle.changePassword(
      user,
      body.currentPassword,
      body.newPassword,
      key,
      auditRequestContext(request),
    );
    response.setHeader('Set-Cookie', clearSessionCookie());
    return result;
  }
}
