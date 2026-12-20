import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { DepartureManagementService } from './departure-management.service.js';

@Controller('admin/scheduling/departures')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class DepartureManagementController {
  constructor(private readonly departures: DepartureManagementService) {}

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
    const filters: { product?: string; pricePackage?: string; from?: string; to?: string; status?: string } = {};
    if (product !== undefined) filters.product = product;
    if (pricePackage !== undefined) filters.pricePackage = pricePackage;
    if (from !== undefined) filters.from = from;
    if (to !== undefined) filters.to = to;
    if (status !== undefined) filters.status = status;
    return this.departures.list(filters);
  }
}
