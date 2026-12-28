import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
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
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import {
  CreateTravelProductDto,
  PreviewTravelProductRevisionDto,
  PublishTravelProductRevisionDto,
  UnpublishTravelProductDto,
  ReplaceProductDestinationsDto,
  ReplaceProductExperienceCategoriesDto,
  ReplaceProductFacilitiesDto,
  ReplaceProductRequirementsDto,
  ReplaceProductSafetyNoticesDto,
  ReplaceTravelProductMediaDto,
  ReviewTravelProductRevisionDto,
  UpdateTravelProductDraftDto,
  SetTravelProductAvailabilityDto,
} from './dto/travel-product-admin.dto.js';
import { TravelProductAdminService } from './travel-product-admin.service.js';
import { TravelProductPreviewMediaService } from './travel-product-preview-media.service.js';

@Controller('admin/catalog/travel-products')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class TravelProductAdminController {
  constructor(
    private readonly products: TravelProductAdminService,
    private readonly previewMediaService: TravelProductPreviewMediaService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.read')
  async list(
    @Query('participationType') participationType: string | undefined,
    @Query('status') status: string | undefined,
    @Query('search') search: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const result = await this.products.list({
      ...(participationType !== undefined ? { participationType } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(search !== undefined ? { search } : {}),
      ...(page !== undefined ? { page } : {}),
      ...(pageSize !== undefined ? { pageSize } : {}),
    });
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

  @Get('availability')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.read')
  async listAvailability(@Req() request: ApiRequest) {
    const data = await this.products.listAvailability();
    return { data: data.items, meta: { requestId: request.requestId } };
  }

  @Post(':productId/availability')
  @HttpCode(200)
  @UseGuards(CsrfGuard, StepUpGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.availability.manage')
  @RequireStepUp(300)
  async setAvailability(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: SetTravelProductAvailabilityDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.setAvailability(
      productId,
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post()
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.create')
  async create(
    @Body() body: CreateTravelProductDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.create(
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get(':productId/media')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.read', 'catalog.product.media.read')
  async listMediaAssociations(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.listMediaAssociations(productId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Get(':productId/preview-media/:mediaAssetId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @RequirePermissions('catalog.product.read', 'catalog.product.media.read')
  async previewMedia(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('mediaAssetId', ParseUUIDPipe) mediaAssetId: string,
    @Query('revisionId', ParseUUIDPipe) revisionId: string,
  ) {
    const media = await this.previewMediaService.streamPreviewMedia(
      productId,
      revisionId,
      mediaAssetId,
    );
    return new StreamableFile(media.body, {
      type: media.mimeType,
      disposition: 'inline',
      ...(media.sizeBytes !== null ? { length: media.sizeBytes } : {}),
    });
  }

  @Get(':productId')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.read')
  async get(@Param('productId', ParseUUIDPipe) productId: string, @Req() request: ApiRequest) {
    const data = await this.products.get(productId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':productId/preview')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.read', 'catalog.product.media.read')
  async preview(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: PreviewTravelProductRevisionDto,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.preview(productId, body);
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':productId/publish')
  @HttpCode(200)
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.publish')
  async publish(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: PublishTravelProductRevisionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.publish(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':productId/unpublish')
  @HttpCode(200)
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.publish')
  async unpublish(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: UnpublishTravelProductDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.unpublish(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post(':productId/review')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.review')
  async review(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReviewTravelProductRevisionDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.review(
      productId,
      body.revisionId,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':productId/destinations')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.update')
  async replaceDestinations(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReplaceProductDestinationsDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.replaceDestinations(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':productId/experience-categories')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.update')
  async replaceExperienceCategories(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReplaceProductExperienceCategoriesDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.replaceExperienceCategories(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':productId/facilities')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.update')
  async replaceFacilities(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReplaceProductFacilitiesDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.replaceFacilities(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':productId/requirements')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.update')
  async replaceRequirements(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReplaceProductRequirementsDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.replaceRequirements(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':productId/safety-notices')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.update')
  async replaceSafetyNotices(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReplaceProductSafetyNoticesDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.replaceSafetyNotices(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':productId/media')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.media.manage')
  async replaceMedia(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReplaceTravelProductMediaDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.replaceMedia(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':productId/draft')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.update')
  async updateDraft(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: UpdateTravelProductDraftDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.updateDraft(
      productId,
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
