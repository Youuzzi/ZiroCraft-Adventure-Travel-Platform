import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { RuntimeMaintenanceService } from './runtime-maintenance.service.js';
import { RuntimeWorkloadCoordinator } from './runtime-workload-coordinator.service.js';
import { SystemBackupController } from './system-backup.controller.js';
import { SystemBackupService } from './system-backup.service.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [SystemBackupController],
  providers: [RuntimeMaintenanceService, RuntimeWorkloadCoordinator, SystemBackupService],
  exports: [RuntimeMaintenanceService, RuntimeWorkloadCoordinator, SystemBackupService],
})
export class SystemBackupModule {}
