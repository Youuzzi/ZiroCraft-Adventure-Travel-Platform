import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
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
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import {
  CreateItineraryVariantDto,
  DeactivateItineraryVariantDto,
  UpdateItineraryVariantDto,
} from './dto/catalog-itinerary.dto.js';
import { CatalogItineraryService } from './catalog-itinerary.service.js';

@Controller('admin/catalog')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CatalogItineraryController {
  constructor(private readonly itineraries: CatalogItineraryService) {}

  @Get('travel-products/:productId/itineraries')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.itinerary.read')
  async list(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query('packageId') packageId: string | undefined,
    @Query('isActive') isActive: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const data = await this.itineraries.list(productId, {
      ...(packageId !== undefined ? { packageId } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    });
    return { data, meta: { requestId: request.requestId } };
  }

  @Post('travel-products/:productId/itineraries')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.itinerary.manage')
  async create(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: CreateItineraryVariantDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.itineraries.create(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('itineraries/:variantId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.itinerary.manage')
  async update(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() body: UpdateItineraryVariantDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.itineraries.update(
      variantId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Post('itineraries/:variantId/deactivate')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.itinerary.manage')
  async deactivate(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() body: DeactivateItineraryVariantDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.itineraries.deactivate(
      variantId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
