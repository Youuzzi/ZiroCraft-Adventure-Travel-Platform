import { Body, Controller, Header, Headers, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { CreateDomainMediaUploadIntentDto } from '../media/dto/create-domain-media-upload-intent.dto.js';
import { MediaRuntimeService } from '../media/media-runtime.service.js';

@Controller('admin/catalog/media')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CatalogMediaController {
  constructor(private readonly media: MediaRuntimeService) {}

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
    return this.media.createCatalogUploadIntent(body, user.userId, idempotencyKey ?? '', auditRequestContext(request));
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
    return this.media.completeCmsCatalogUpload(mediaAssetId, user.userId, auditRequestContext(request));
  }
}
