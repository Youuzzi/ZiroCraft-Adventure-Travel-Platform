import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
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
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { CreateDepartureDto } from './create-departure.dto.js';
import { UpdateDepartureDto } from './update-departure.dto.js';
import { ReplaceDepartureMeetingPointsDto } from './replace-departure-meeting-points.dto.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { DepartureManagementService } from './departure-management.service.js';

@Controller('admin/scheduling/departures')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class DepartureManagementController {
  constructor(private readonly departures: DepartureManagementService) {}

  @Post()
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('scheduling.departure.create')
  create(
    @Body() body: CreateDepartureDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.departures.create(body, key, user.userId, auditRequestContext(request));
  }

  @Put(':id')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('scheduling.departure.update')
  update(
    @Param('id') id: string,
    @Body() body: UpdateDepartureDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.departures.update(id, body, key, user.userId, auditRequestContext(request));
  }

  @Put(':id/meeting-points')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('scheduling.departure.meeting_point.manage')
  replaceMeetingPoints(
    @Param('id') id: string,
    @Body() body: ReplaceDepartureMeetingPointsDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.departures.replaceMeetingPoints(
      id,
      body,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('scheduling.departure.read')
  get(@Param('id') id: string) {
    return this.departures.get(id);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('scheduling.departure.read')
  list(
    @Query('product') product: string | undefined,
    @Query('package') pricePackage: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('status') status: string | undefined,
  ) {
    const filters: {
      product?: string;
      pricePackage?: string;
      from?: string;
      to?: string;
      status?: string;
    } = {};
    if (product !== undefined) filters.product = product;
    if (pricePackage !== undefined) filters.pricePackage = pricePackage;
    if (from !== undefined) filters.from = from;
    if (to !== undefined) filters.to = to;
    if (status !== undefined) filters.status = status;
    return this.departures.list(filters);
  }
}
