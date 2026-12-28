import {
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
import { CatalogSourceService } from './catalog-source.service.js';
import {
  CreateDestinationDto,
  CreateExperienceCategoryDto,
  SetDestinationCoverDto,
  UpdateDestinationDto,
  UpdateExperienceCategoryDto,
} from './dto/catalog-source.dto.js';

@Controller('admin/catalog')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CatalogSourceController {
  constructor(private readonly catalog: CatalogSourceService) {}

  @Get('destinations')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.destination.read')
  async listDestinations(
    @Query('status') status: string | undefined,
    @Query('search') search: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const result = await this.catalog.listDestinations({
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

  @Post('destinations')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.destination.manage')
  async createDestination(
    @Body() body: CreateDestinationDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.catalog.createDestination(
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('destinations/:destinationId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.destination.manage')
  async updateDestination(
    @Param('destinationId', ParseUUIDPipe) id: string,
    @Body() body: UpdateDestinationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.catalog.updateDestination(
      id,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('destinations/:destinationId/cover')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.destination.manage')
  async setDestinationCover(
    @Param('destinationId', ParseUUIDPipe) id: string,
    @Body() body: SetDestinationCoverDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.catalog.setDestinationCover(
      id,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Delete('destinations/:destinationId/cover')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.destination.manage')
  async removeDestinationCover(
    @Param('destinationId', ParseUUIDPipe) id: string,
    @Query('expectedUpdatedAt') expectedUpdatedAt: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.catalog.removeDestinationCover(
      id,
      expectedUpdatedAt,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('experience-categories')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.experience_category.read')
  async listExperienceCategories(
    @Query('status') status: string | undefined,
    @Query('search') search: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const result = await this.catalog.listExperienceCategories({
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

  @Post('experience-categories')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.experience_category.manage')
  async createExperienceCategory(
    @Body() body: CreateExperienceCategoryDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.catalog.createExperienceCategory(
      body,
      user.userId,
      key ?? '',
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Put('experience-categories/:categoryId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('catalog.experience_category.manage')
  async updateExperienceCategory(
    @Param('categoryId', ParseUUIDPipe) id: string,
    @Body() body: UpdateExperienceCategoryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.catalog.updateExperienceCategory(
      id,
      body,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
