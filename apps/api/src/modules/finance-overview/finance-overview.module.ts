import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceOverviewController } from './finance-overview.controller.js';
import { FinanceOverviewService } from './finance-overview.service.js';
import { FinanceReportController } from './finance-report.controller.js';
import { FinanceReportService } from './finance-report.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceOverviewController, FinanceReportController],
  providers: [FinanceOverviewService, FinanceReportService],
})
export class FinanceOverviewModule {}
