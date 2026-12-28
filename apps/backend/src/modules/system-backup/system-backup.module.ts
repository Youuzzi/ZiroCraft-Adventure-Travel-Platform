import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { FinanceOverviewModule } from '../finance-overview/finance-overview.module.js';
import { RuntimeMaintenanceService } from './runtime-maintenance.service.js';
import { RuntimeWorkloadCoordinator } from './runtime-workload-coordinator.service.js';
import { SystemBackupController } from './system-backup.controller.js';
import { SystemBackupService } from './system-backup.service.js';
import { SystemBackupRestoreController } from './system-backup-restore.controller.js';
import { SystemBackupRestoreService } from './system-backup-restore.service.js';

@Module({
  imports: [
    IdentityAccessModule,
    MediaModule,
    PaymentModule,
    WhatsAppModule,
    FinanceOverviewModule,
  ],
  controllers: [SystemBackupController, SystemBackupRestoreController],
  providers: [
    RuntimeMaintenanceService,
    RuntimeWorkloadCoordinator,
    SystemBackupService,
    SystemBackupRestoreService,
  ],
  exports: [
    RuntimeMaintenanceService,
    RuntimeWorkloadCoordinator,
    SystemBackupService,
    SystemBackupRestoreService,
  ],
})
export class SystemBackupModule {}
