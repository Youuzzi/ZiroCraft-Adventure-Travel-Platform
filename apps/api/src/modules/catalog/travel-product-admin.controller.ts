import { Body, Controller, Get, Header, Headers, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { CreateTravelProductDto, ReplaceTravelProductMediaDto, ReviewTravelProductRevisionDto, UpdateTravelProductDraftDto } from './dto/travel-product-admin.dto.js';
import { TravelProductAdminService } from './travel-product-admin.service.js';

@Controller('admin/catalog/travel-products')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class TravelProductAdminController {
  constructor(private readonly products: TravelProductAdminService) {}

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
        page: result.page, pageSize: result.pageSize, totalItems: result.total,
        totalPages: Math.ceil(result.total / result.pageSize), requestId: request.requestId,
      },
    };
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
    const data = await this.products.create(body, user.userId, key ?? '', auditRequestContext(request));
    return { data, meta: { requestId: request.requestId } };
  }

  @Get(':productId')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.read')
  async get(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.products.get(productId);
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
      productId, body.revisionId, user.userId, key ?? '', auditRequestContext(request),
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
    const data = await this.products.replaceMedia(productId, body, user.userId, auditRequestContext(request));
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
      productId, body, user.userId, key ?? '', auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
