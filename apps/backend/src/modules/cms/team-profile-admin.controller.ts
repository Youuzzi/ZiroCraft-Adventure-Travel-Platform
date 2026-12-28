import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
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
import {
  ArchiveTeamMemberProfileDto,
  PreviewTeamMemberProfileDto,
  PublishTeamMemberProfileDto,
  UnpublishTeamMemberProfileDto,
} from './dto/team-member-lifecycle.dto.js';
import { CreateTeamMemberProfileDto } from './dto/create-team-member-profile.dto.js';
import { ReorderTeamMemberProfilesDto } from './dto/reorder-team-member-profiles.dto.js';
import { UpdateTeamMemberProfileDraftDto } from './dto/update-team-member-profile-draft.dto.js';
import { TeamMemberProfileService } from './team-profile.service.js';

@Controller('admin/team-members')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class TeamMemberProfileAdminController {
  constructor(private readonly profiles: TeamMemberProfileService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.read')
  async list(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('category') category: string | undefined,
    @Query('status') status: string | undefined,
    @Query('search') search: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const result = await this.profiles.listAdmin({ page, pageSize, category, status, search });
    return {
      data: result.items,
      meta: {
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.total,
        totalPages: Math.ceil(result.total / result.pageSize),
        requestId: request.requestId,
      },
    };
  }

  @Get(':profileId')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.read')
  async get(@Param('profileId', ParseUUIDPipe) profileId: string, @Req() request: ApiRequest) {
    return {
      data: await this.profiles.getAdmin(profileId),
      meta: { requestId: request.requestId },
    };
  }

  @Post()
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.create')
  async create(
    @Body() body: CreateTeamMemberProfileDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.profiles.create(
      body,
      user.userId,
      idempotencyKey ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':profileId/preview')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.preview')
  async preview(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: PreviewTeamMemberProfileDto,
    @Req() request: ApiRequest,
  ) {
    const data = await this.profiles.preview(profileId, body.revisionId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Get(':profileId/preview-media/:mediaAssetId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @RequirePermissions('cms.team_member.preview')
  async previewMedia(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Param('mediaAssetId', ParseUUIDPipe) mediaAssetId: string,
    @Query('revisionId', ParseUUIDPipe) revisionId: string,
  ) {
    const media = await this.profiles.streamPreviewMedia(profileId, revisionId, mediaAssetId);
    return new StreamableFile(media.body, {
      type: media.mimeType,
      disposition: 'inline',
      ...(media.sizeBytes !== null ? { length: media.sizeBytes } : {}),
    });
  }

  @Put(':profileId/draft')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.update')
  async updateDraft(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: UpdateTeamMemberProfileDraftDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.profiles.updateDraft(
      profileId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':profileId/publish')
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.publish')
  @RequireStepUp(300)
  async publish(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: PublishTeamMemberProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.profiles.publish(
      profileId,
      body.expectedRevisionId,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':profileId/unpublish')
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.publish')
  @RequireStepUp(300)
  async unpublish(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: UnpublishTeamMemberProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.profiles.unpublish(
      profileId,
      body.expectedPublishedRevisionId,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':profileId/archive')
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.archive')
  @RequireStepUp(300)
  async archive(
    @Param('profileId', ParseUUIDPipe) profileId: string,
    @Body() body: ArchiveTeamMemberProfileDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.profiles.archive(
      profileId,
      body.expectedVersion,
      body.reason,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('order')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.team_member.reorder')
  async reorder(
    @Body() body: ReorderTeamMemberProfilesDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.profiles.reorder(
      body.orderedProfileIds,
      body.expectedVersions,
      user.userId,
      idempotencyKey ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
