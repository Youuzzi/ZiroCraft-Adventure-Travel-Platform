import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CreateDomainMediaUploadIntentDto } from '../media/dto/create-domain-media-upload-intent.dto.js';
import { MakeMediaPublicDto } from '../media/dto/make-media-public.dto.js';
import { RequestMediaRescanDto } from '../media/dto/request-media-rescan.dto.js';
import { MediaLibraryService } from '../media/media-library.service.js';
import { MediaRuntimeService } from '../media/media-runtime.service.js';
import { MediaVisibilityService } from '../media/media-visibility.service.js';

@Controller('admin/catalog/media')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CatalogMediaController {
  constructor(
    private readonly media: MediaRuntimeService,
    private readonly library: MediaLibraryService,
    private readonly visibility: MediaVisibilityService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.media.read')
  list(
    @Query('scanStatus') scanStatus: string | undefined,
    @Query('visibility') visibility: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
  ) {
    return this.library.listCatalogMedia({ scanStatus, visibility, page, pageSize });
  }

  @Get(':mediaAssetId')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.media.read')
  get(@Param('mediaAssetId', ParseUUIDPipe) mediaAssetId: string) {
    return this.library.getCatalogMedia(mediaAssetId);
  }

  @Post('upload-intents')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.media.upload')
  createUploadIntent(
    @Body() body: CreateDomainMediaUploadIntentDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.media.createCatalogUploadIntent(
      body,
      user.userId,
      idempotencyKey ?? '',
      auditRequestContext(request),
    );
  }

  @Post(':mediaAssetId/complete')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.media.upload')
  completeUpload(
    @Param('mediaAssetId', ParseUUIDPipe) mediaAssetId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.media.completeCatalogUpload(
      mediaAssetId,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post(':mediaAssetId/rescan')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.media.manage')
  requestRescan(
    @Param('mediaAssetId', ParseUUIDPipe) mediaAssetId: string,
    @Body() body: RequestMediaRescanDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.library.requestCatalogRescan(
      mediaAssetId,
      user.userId,
      body.reason,
      idempotencyKey ?? '',
      auditRequestContext(request),
    );
  }

  @Post(':mediaAssetId/make-public')
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.media.manage')
  @RequireStepUp(300)
  makePublic(
    @Param('mediaAssetId', ParseUUIDPipe) mediaAssetId: string,
    @Body() body: MakeMediaPublicDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.visibility.makeCatalogMediaPublic(
      mediaAssetId,
      user,
      {
        reason: body.reason,
        expectedUpdatedAt: body.expectedUpdatedAt,
        idempotencyKey: idempotencyKey ?? '',
      },
      auditRequestContext(request),
    );
  }
}
