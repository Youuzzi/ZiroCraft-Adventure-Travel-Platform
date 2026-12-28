import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceOverviewController } from './finance-overview.controller.js';
import { FinanceOverviewService } from './finance-overview.service.js';
import { FinanceReportController } from './finance-report.controller.js';
import { FinanceReportExportController } from './finance-report-export.controller.js';
import { FinanceReportExportService } from './finance-report-export.service.js';
import { FinanceReportService } from './finance-report.service.js';
import { FinanceExportDatabaseConnections } from './finance-export-database-connections.service.js';
import { FinanceExportArtifactStorage } from './finance-export-artifact-storage.service.js';
import { FinanceReportExportWorker } from './finance-report-export.worker.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceOverviewController, FinanceReportController, FinanceReportExportController],
  providers: [
    FinanceOverviewService,
    FinanceReportService,
    FinanceReportExportService,
    FinanceExportDatabaseConnections,
    FinanceExportArtifactStorage,
    FinanceReportExportWorker,
  ],
  exports: [
    FinanceExportDatabaseConnections,
    FinanceExportArtifactStorage,
    FinanceReportExportWorker,
  ],
})
export class FinanceOverviewModule {}
