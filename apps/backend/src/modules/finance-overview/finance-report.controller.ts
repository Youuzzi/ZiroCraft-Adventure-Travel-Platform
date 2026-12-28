import { Controller, Get, Header, Param, Query, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { FinanceReportService } from './finance-report.service.js';

@Controller('admin/finance/reports')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class FinanceReportController {
  constructor(private readonly reports: FinanceReportService) {}

  @Get(':reportKey')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('finance.report.read')
  async getReport(
    @Param('reportKey') reportKey: string,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const data = await this.reports.getReport(reportKey, {
      ...(from !== undefined ? { from } : {}),
      ...(to !== undefined ? { to } : {}),
    });
    return { data, meta: { requestId: request.requestId } };
  }
}
