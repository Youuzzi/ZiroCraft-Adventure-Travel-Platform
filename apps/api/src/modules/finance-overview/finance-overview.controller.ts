import { Controller, Get, Header, Query, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { FinanceOverviewService } from './finance-overview.service.js';

@Controller('admin/finance')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class FinanceOverviewController {
  constructor(private readonly overview: FinanceOverviewService) {}

  @Get('overview')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('finance.read')
  async getOverview(
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const data = await this.overview.getOverview({
      ...(from !== undefined ? { from } : {}),
      ...(to !== undefined ? { to } : {}),
    });
    return { data, meta: { requestId: request.requestId } };
  }
}
