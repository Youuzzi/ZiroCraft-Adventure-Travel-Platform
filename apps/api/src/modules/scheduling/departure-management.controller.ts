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
    return this.departures.list({ product, pricePackage, from, to, status });
  }
}
