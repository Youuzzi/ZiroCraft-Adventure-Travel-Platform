import { Body, Controller, Get, Header, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { SiteConfigurationService } from './site-configuration.service.js';
import { CmsStarterProvisioningService } from './cms-starter-provisioning.service.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import {
  PreviewSiteConfigurationDto,
  PublishSiteConfigurationDto,
  SaveSiteConfigurationDraftDto,
  UnpublishSiteConfigurationDto,
} from './dto/site-configuration-workflow.dto.js';

@Controller('admin/cms/site-configuration')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class SiteConfigurationAdminController {
  constructor(
    private readonly site: SiteConfigurationService,
    private readonly starter: CmsStarterProvisioningService,
  ) {}

  @Post('provision')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.site_configuration.manage')
  async provision(@CurrentUser() user: AuthenticatedUser, @Req() request: ApiRequest) {
    return {
      data: await this.starter.provision(user.userId, auditRequestContext(request)),
      meta: { requestId: request.requestId },
    };
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.site_configuration.read')
  async get(@Req() request: ApiRequest) {
    return { data: await this.site.getAdmin(), meta: { requestId: request.requestId } };
  }

  @Put('draft')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.site_configuration.manage')
  async saveDraft(
    @Body() body: SaveSiteConfigurationDraftDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return {
      data: await this.site.saveDraft(
        body.expectedRevisionId,
        body.contentSnapshot,
        body.mediaAssociations,
        user.userId,
        auditRequestContext(request),
      ),
      meta: { requestId: request.requestId },
    };
  }

  @Post('preview')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.site_configuration.read')
  async preview(
    @Body() body: PreviewSiteConfigurationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return {
      data: await this.site.preview(body.revisionId, user.userId, auditRequestContext(request)),
      meta: { requestId: request.requestId },
    };
  }

  @Post('publish')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequireStepUp(300)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.site_configuration.manage')
  async publish(
    @Body() body: PublishSiteConfigurationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return {
      data: await this.site.publish(
        body.expectedRevisionId,
        user.userId,
        auditRequestContext(request),
      ),
      meta: { requestId: request.requestId },
    };
  }

  @Post('unpublish')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequireStepUp(300)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.site_configuration.manage')
  async unpublish(
    @Body() body: UnpublishSiteConfigurationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return {
      data: await this.site.unpublish(body.reason, user.userId, auditRequestContext(request)),
      meta: { requestId: request.requestId },
    };
  }
}
