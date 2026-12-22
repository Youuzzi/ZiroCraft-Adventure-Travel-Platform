import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { RuntimeMaintenanceService } from './runtime-maintenance.service.js';
import { RuntimeWorkloadCoordinator } from './runtime-workload-coordinator.service.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  providers: [RuntimeMaintenanceService, RuntimeWorkloadCoordinator],
  exports: [RuntimeMaintenanceService, RuntimeWorkloadCoordinator],
})
export class SystemBackupModule {}
