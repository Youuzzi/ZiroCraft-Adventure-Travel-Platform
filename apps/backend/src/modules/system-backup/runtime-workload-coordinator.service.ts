import { Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { IdentityEmailDeliveryWorker } from '../identity-access/security/identity-email-delivery.worker.js';
import { MediaCacheInvalidationWorker } from '../media/media-cache-invalidation.worker.js';
import { MediaCleanupWorker } from '../media/media-cleanup.worker.js';
import { MediaScanWorker } from '../media/media-scan.worker.js';
import { MediaVariantWorker } from '../media/media-variant.worker.js';
import { PaymentH3ForfeitureWorker } from '../payment/payment-h3-forfeiture.worker.js';
import { WhatsAppDeliveryWorker } from '../whatsapp/whatsapp-delivery.worker.js';
import { FinanceExportDatabaseConnections } from '../finance-overview/finance-export-database-connections.service.js';
import { FinanceReportExportWorker } from '../finance-overview/finance-report-export.worker.js';
import { FinanceExportArtifactStorage } from '../finance-overview/finance-export-artifact-storage.service.js';

@Injectable()
export class RuntimeWorkloadCoordinator {
  private readonly workers: Array<{
    pauseForMaintenance(): Promise<void>;
    resumeAfterMaintenance(): Promise<void> | void;
  }>;

  constructor(
    private readonly prisma: PrismaService,
    identityEmail: IdentityEmailDeliveryWorker,
    mediaScan: MediaScanWorker,
    mediaCleanup: MediaCleanupWorker,
    mediaVariant: MediaVariantWorker,
    mediaCache: MediaCacheInvalidationWorker,
    paymentH3: PaymentH3ForfeitureWorker,
    whatsapp: WhatsAppDeliveryWorker,
    private readonly financeExportWorker: FinanceReportExportWorker,
    private readonly financeExportDatabases: FinanceExportDatabaseConnections,
    private readonly financeExportStorage: FinanceExportArtifactStorage,
  ) {
    // Pause in dependency order; resume in reverse so DB connections return before the worker.
    this.workers = [
      identityEmail,
      mediaScan,
      mediaCleanup,
      mediaVariant,
      mediaCache,
      paymentH3,
      whatsapp,
      financeExportWorker,
      financeExportDatabases,
    ];
  }

  async pauseWorkers(): Promise<void> {
    for (const worker of this.workers) await worker.pauseForMaintenance();
  }

  async disconnectDatabase(): Promise<void> {
    await this.prisma.$disconnect();
  }

  async reconnectDatabase(): Promise<void> {
    await this.prisma.$connect();
  }

  async invalidateFinanceExportsAfterRestore(): Promise<void> {
    if (!this.financeExportDatabases.isConfigured) {
      const activeJobs = await this.prisma.$queryRawUnsafe<Array<{ count: string }>>(
        "SELECT count(*)::text AS count FROM finance_report_export_jobs WHERE status IN ('QUEUED','RUNNING','SUCCEEDED')",
      );
      if (Number(activeJobs[0]?.count ?? '0') > 0) {
        throw new Error('FINANCE_EXPORT_DATABASE_CONNECTIONS_REQUIRED_FOR_RESTORE');
      }
      await this.financeExportStorage.deleteAllArtifacts();
      return;
    }
    await this.financeExportDatabases.resumeAfterMaintenance();
    await this.financeExportWorker.invalidateAfterRestore();
  }

  async resumeWorkers(): Promise<void> {
    try {
      for (const worker of [...this.workers].reverse()) await worker.resumeAfterMaintenance();
    } catch (error) {
      for (const worker of [...this.workers].reverse()) {
        try {
          await worker.pauseForMaintenance();
        } catch {
          /* Keep the maintenance fence closed on partial resume. */
        }
      }
      throw error;
    }
  }
}
