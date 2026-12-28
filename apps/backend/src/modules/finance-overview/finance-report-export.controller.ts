import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { CreateFinanceReportExportDto } from './create-report-export.dto.js';
import { FINANCE_REPORT_EXPORT_KEYS } from './create-report-export.dto.js';
import { FinanceReportExportService } from './finance-report-export.service.js';

@Controller('admin/finance/reports')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class FinanceReportExportController {
  constructor(private readonly exports: FinanceReportExportService) {}

  @Post(':reportKey/exports')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequireStepUp(300)
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('finance.report.export')
  async create(
    @Param('reportKey') reportKey: string,
    @Body() body: CreateFinanceReportExportDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    if (
      !FINANCE_REPORT_EXPORT_KEYS.includes(reportKey as (typeof FINANCE_REPORT_EXPORT_KEYS)[number])
    ) {
      throw new BadRequestException({ code: 'FINANCE_REPORT_KEY_INVALID' });
    }
    const data = await this.exports.create(
      { ...body, reportKey: reportKey as (typeof FINANCE_REPORT_EXPORT_KEYS)[number] },
      key,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('exports/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('finance.report.export')
  async getStatus(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.exports.getStatus(id, user.userId);
    return { data, meta: { requestId: request.requestId } };
  }

  @Get('exports/:id/download')
  @UseGuards(StepUpGuard)
  @RequireStepUp(300)
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('finance.report.download')
  async download(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query('reason') reason: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.exports.getDownload(
      id,
      user.userId,
      reason,
      auditRequestContext(request),
    );
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Vary', 'Cookie, Origin');
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="' + file.filename + '"');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Length', String(file.content.length));
    response.status(200).send(file.content);
  }
}
