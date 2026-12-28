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
import {
  CreateCmsPageDto,
  PreviewCmsPageDto,
  PublishCmsPageDto,
  UnpublishCmsPageDto,
  UpdateCmsPageDraftDto,
} from './dto/cms-page.dto.js';
import { RenameCmsPageSlugDto } from './dto/rename-cms-page-slug.dto.js';
import { CmsPageService } from './cms-page.service.js';

@Controller('admin/cms/pages')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CmsPageAdminController {
  constructor(private readonly pages: CmsPageService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.page.read')
  async list(@Req() request: ApiRequest) {
    return { data: await this.pages.listAdmin(), meta: { requestId: request.requestId } };
  }

  @Get(':pageId')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.page.read')
  async get(@Param('pageId', ParseUUIDPipe) pageId: string, @Req() request: ApiRequest) {
    return { data: await this.pages.getAdmin(pageId), meta: { requestId: request.requestId } };
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('cms.page.create')
  async create(
    @Body() body: CreateCmsPageDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pages.create(
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':pageId/preview')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.page.preview')
  async preview(
    @Param('pageId', ParseUUIDPipe) pageId: string,
    @Body() body: PreviewCmsPageDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return {
      data: await this.pages.preview(
        pageId,
        body.revisionId,
        user.userId,
        auditRequestContext(request),
      ),
      meta: { requestId: request.requestId },
    };
  }

  @Put(':pageId/draft')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('cms.page.update')
  async updateDraft(
    @Param('pageId', ParseUUIDPipe) pageId: string,
    @Body() body: UpdateCmsPageDraftDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pages.updateDraft(
      pageId,
      body.expectedRevisionId,
      body.contentSnapshot,
      body.mediaAssociations,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':pageId/rename-slug')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfGuard)
  @RequirePermissions('cms.page.update')
  async renameSlug(
    @Param('pageId', ParseUUIDPipe) pageId: string,
    @Body() body: RenameCmsPageSlugDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pages.renameSlug(
      pageId,
      body.newSlug,
      body.expectedRevisionId,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':pageId/publish')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequirePermissions('cms.page.publish')
  @RequireStepUp(300)
  async publish(
    @Param('pageId', ParseUUIDPipe) pageId: string,
    @Body() body: PublishCmsPageDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pages.publish(
      pageId,
      body.expectedRevisionId,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':pageId/unpublish')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequirePermissions('cms.page.publish')
  @RequireStepUp(300)
  async unpublish(
    @Param('pageId', ParseUUIDPipe) pageId: string,
    @Body() body: UnpublishCmsPageDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pages.unpublish(
      pageId,
      body.expectedPublishedRevisionId,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
