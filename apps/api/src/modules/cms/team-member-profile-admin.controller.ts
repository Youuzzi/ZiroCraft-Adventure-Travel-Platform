import {
  Body, Controller, Get, Header, Headers, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards,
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
import { ArchiveTeamMemberProfileDto, PreviewTeamMemberProfileDto, PublishTeamMemberProfileDto, UnpublishTeamMemberProfileDto } from './dto/team-member-lifecycle.dto.js';
import { CreateTeamMemberProfileDto } from './dto/create-team-member-profile.dto.js';
import { ReorderTeamMemberProfilesDto } from './dto/reorder-team-member-profiles.dto.js';
import { UpdateTeamMemberProfileDraftDto } from './dto/update-team-member-profile-draft.dto.js';
import { TeamMemberProfileService } from './team-member-profile.service.js';

@Controller('admin/team-members')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class TeamMemberProfileAdminController {
  constructor(private readonly profiles: TeamMemberProfileService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.read')
  list(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('category') category: string | undefined,
    @Query('status') status: string | undefined,
    @Query('search') search: string | undefined,
  ) {
    return this.profiles.listAdmin({ page, pageSize, category, status, search });
  }

  @Get(':profileId')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.read')
  get(@Param('profileId', ParseUUIDPipe) profileId: string) {
    return this.profiles.getAdmin(profileId);
  }

  @Post()
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.create')
  create(
    @Body() body: CreateTeamMemberProfileDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.profiles.create(body, user.userId, idempotencyKey ?? '', auditRequestContext(request));
  }

  @Post(':profileId/preview')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.preview')
  preview(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: PreviewTeamMemberProfileDto,
  ) {
    return this.profiles.preview(profileId, body.revisionId);
  }

  @Put(':profileId/draft')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.update')
  updateDraft(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: UpdateTeamMemberProfileDraftDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.profiles.updateDraft(profileId, body, user.userId, auditRequestContext(request));
  }

  @Post(':profileId/publish')
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.publish')
  @RequireStepUp(300)
  publish(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: PublishTeamMemberProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.profiles.publish(profileId, body.expectedRevisionId, user.userId, auditRequestContext(request));
  }

  @Post(':profileId/unpublish')
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.publish')
  @RequireStepUp(300)
  unpublish(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: UnpublishTeamMemberProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.profiles.unpublish(profileId, body.expectedPublishedRevisionId, user.userId, auditRequestContext(request));
  }

  @Post(':profileId/archive')
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.archive')
  @RequireStepUp(300)
  archive(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: ArchiveTeamMemberProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.profiles.archive(profileId, body.expectedVersion, body.reason, user.userId, auditRequestContext(request));
  }

  @Put('order')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.reorder')
  reorder(
    @Body() body: ReorderTeamMemberProfilesDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.profiles.reorder(
      body.orderedProfileIds, body.expectedVersions, user.userId, idempotencyKey ?? '', auditRequestContext(request),
    );
  }
}
