import {
  Body, Controller, Delete, Get, Header, Headers, Param, ParseUUIDPipe, Post,
  Put, Query, Req, UseGuards,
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
  CreatePricePackageDto, CreatePricePackageTierDto, ReplaceProductAddOnEligibilityDto,
  UpdatePricePackageDto, UpdatePricePackageTierDto,
} from './dto/catalog-pricing.dto.js';
import { CatalogPricingService } from './catalog-pricing.service.js';

@Controller('admin')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CatalogPricingController {
  constructor(private readonly pricing: CatalogPricingService) {}

  @Get('catalog/travel-products/:productId/packages')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.read')
  async listPackages(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.listPackages(productId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Post('catalog/travel-products/:productId/packages')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async createPackage(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: CreatePricePackageDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.createPackage(
      productId, body, user.userId, key ?? '', auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('pricing/packages/:packageId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async updatePackage(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Body() body: UpdatePricePackageDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.updatePackage(
      packageId, body, user.userId, auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('pricing/packages/:packageId/tiers')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.read')
  async listPackageTiers(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.listPackageTiers(packageId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Post('pricing/packages/:packageId/tiers')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async createPackageTier(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Body() body: CreatePricePackageTierDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.createPackageTier(
      packageId, body, user.userId, key ?? '', auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('pricing/packages/:packageId/tiers/:tierId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async updatePackageTier(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Param('tierId', ParseUUIDPipe) tierId: string,
    @Body() body: UpdatePricePackageTierDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.updatePackageTier(
      packageId, tierId, body, user.userId, auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Delete('pricing/packages/:packageId/tiers/:tierId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async deletePackageTier(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Param('tierId', ParseUUIDPipe) tierId: string,
    @Query('expectedUpdatedAt') expectedUpdatedAt: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.deletePackageTier(
      packageId, tierId, expectedUpdatedAt, user.userId, auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('catalog/travel-products/:productId/add-ons/:productAddOnId/eligibility')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.add_on.read')
  async listProductAddOnEligibility(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('productAddOnId', ParseUUIDPipe) productAddOnId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.listProductAddOnEligibility(productId, productAddOnId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('catalog/travel-products/:productId/add-ons/:productAddOnId/eligibility')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.add_on.manage')
  async replaceProductAddOnEligibility(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('productAddOnId', ParseUUIDPipe) productAddOnId: string,
    @Body() body: ReplaceProductAddOnEligibilityDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.pricing.replaceProductAddOnEligibility(
      productId, productAddOnId, body, user.userId, auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
