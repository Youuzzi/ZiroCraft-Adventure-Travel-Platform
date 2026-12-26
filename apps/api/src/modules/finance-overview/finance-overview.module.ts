import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceOverviewController } from './finance-overview.controller.js';
import { FinanceOverviewService } from './finance-overview.service.js';
import { FinanceReportController } from './finance-report.controller.js';
import { FinanceReportService } from './finance-report.service.js';
import { FinanceExportDatabaseConnections } from './finance-export-database-connections.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceOverviewController, FinanceReportController],
  providers: [FinanceOverviewService, FinanceReportService, FinanceExportDatabaseConnections],
  exports: [FinanceExportDatabaseConnections],
})
export class FinanceOverviewModule {}
