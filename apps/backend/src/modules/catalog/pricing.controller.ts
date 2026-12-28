import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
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
  CreateAddOnDto,
  CreateMeetingPointDto,
  CreatePricePackageDto,
  CreatePricePackageTierDto,
  ReplacePackageExclusionsDto,
  ReplacePackageInclusionsDto,
  ReplacePackageMeetingPointPricesDto,
  ReplaceProductAddOnsDto,
  ReplaceProductAddOnEligibilityDto,
  UpdateAddOnDto,
  UpdateMeetingPointDto,
  UpdatePricePackageDto,
  UpdatePricePackageTierDto,
} from './dto/pricing.dto.js';
import { MeetingPointPricingService } from './meeting-point.service.js';
import { AddOnPricingService } from './add-on.service.js';
import { PricePackageService } from './package.service.js';

@Controller('admin')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CatalogPricingController {
  constructor(
    private readonly meetingPoints: MeetingPointPricingService,
    private readonly addOns: AddOnPricingService,
    private readonly packages: PricePackageService,
  ) {}

  @Get('meeting-points')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.meeting_point.read')
  async listMeetingPoints(
    @Query('isActive') isActive: string | undefined,
    @Query('search') search: string | undefined,
    @Req() request: ApiRequest,
  ) {
    if (isActive !== undefined && isActive !== 'true' && isActive !== 'false') {
      throw new BadRequestException({ code: 'QUERY_PARAMETER_INVALID', field: 'isActive' });
    }
    const filters: { isActive?: boolean; search?: string } = {};
    if (isActive !== undefined) filters.isActive = isActive === 'true';
    if (search !== undefined) filters.search = search;
    const data = await this.meetingPoints.listMeetingPoints(filters);
    return { data, meta: { requestId: request.requestId } };
  }

  @Post('meeting-points')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.meeting_point.manage')
  async createMeetingPoint(
    @Body() body: CreateMeetingPointDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.meetingPoints.createMeetingPoint(
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('meeting-points/:meetingPointId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.meeting_point.manage')
  async updateMeetingPoint(
    @Param('meetingPointId', ParseUUIDPipe) meetingPointId: string,
    @Body() body: UpdateMeetingPointDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.meetingPoints.updateMeetingPoint(
      meetingPointId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('pricing/packages/:packageId/meeting-points')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.read')
  async listPackageMeetingPointPrices(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.meetingPoints.listPackageMeetingPointPrices(packageId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('pricing/packages/:packageId/meeting-points')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async replacePackageMeetingPointPrices(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Body() body: ReplacePackageMeetingPointPricesDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.meetingPoints.replacePackageMeetingPointPrices(
      packageId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('pricing/add-ons')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.add_on.read')
  async listAddOns(
    @Query('isActive') isActive: string | undefined,
    @Query('search') search: string | undefined,
    @Req() request: ApiRequest,
  ) {
    if (isActive !== undefined && isActive !== 'true' && isActive !== 'false') {
      throw new BadRequestException({ code: 'QUERY_PARAMETER_INVALID', field: 'isActive' });
    }
    const filters: { isActive?: boolean; search?: string } = {};
    if (isActive !== undefined) filters.isActive = isActive === 'true';
    if (search !== undefined) filters.search = search;
    const data = await this.addOns.listAddOns(filters);
    return { data, meta: { requestId: request.requestId } };
  }

  @Post('pricing/add-ons')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.add_on.manage')
  async createAddOn(
    @Body() body: CreateAddOnDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.addOns.createAddOn(
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('pricing/add-ons/:addOnId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.add_on.manage')
  async updateAddOn(
    @Param('addOnId', ParseUUIDPipe) addOnId: string,
    @Body() body: UpdateAddOnDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.addOns.updateAddOn(
      addOnId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('catalog/travel-products/:productId/add-ons')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.add_on.read')
  async listProductAddOns(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.addOns.listProductAddOns(productId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('catalog/travel-products/:productId/add-ons')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.product.update')
  async replaceProductAddOns(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ReplaceProductAddOnsDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.addOns.replaceProductAddOns(
      productId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('catalog/travel-products/:productId/packages')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.read')
  async listPackages(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.packages.listPackages(productId);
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
    const data = await this.packages.createPackage(
      productId,
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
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
    const data = await this.packages.updatePackage(
      packageId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('pricing/packages/:packageId/inclusions')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.read')
  async listPackageInclusions(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.packages.listPackageInclusions(packageId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('pricing/packages/:packageId/inclusions')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async replacePackageInclusions(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Body() body: ReplacePackageInclusionsDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.packages.replacePackageInclusions(
      packageId,
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('pricing/packages/:packageId/exclusions')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.read')
  async listPackageExclusions(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Req() request: ApiRequest,
  ) {
    const data = await this.packages.listPackageExclusions(packageId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('pricing/packages/:packageId/exclusions')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('pricing.package.manage')
  async replacePackageExclusions(
    @Param('packageId', ParseUUIDPipe) packageId: string,
    @Body() body: ReplacePackageExclusionsDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.packages.replacePackageExclusions(
      packageId,
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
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
    const data = await this.packages.listPackageTiers(packageId);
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
    const data = await this.packages.createPackageTier(
      packageId,
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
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
    const data = await this.packages.updatePackageTier(
      packageId,
      tierId,
      body,
      user.userId,
      auditRequestContext(request),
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
    const data = await this.packages.deletePackageTier(
      packageId,
      tierId,
      expectedUpdatedAt,
      user.userId,
      auditRequestContext(request),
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
    const data = await this.addOns.listProductAddOnEligibility(productId, productAddOnId);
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
    const data = await this.addOns.replaceProductAddOnEligibility(
      productId,
      productAddOnId,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
