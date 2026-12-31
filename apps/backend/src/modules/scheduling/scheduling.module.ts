import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { DepartureManagementController } from './departure-management.controller.js';
import { DepartureManagementService } from './departure-management.service.js';
import { DeparturePublicController } from './departure-public.controller.js';
import { DeparturePublicService } from './departure-public.service.js';
import { CapacityAllocationService } from './capacity-allocation.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [DepartureManagementController, DeparturePublicController],
  providers: [DepartureManagementService, DeparturePublicService, CapacityAllocationService],
  exports: [DeparturePublicService, CapacityAllocationService],
})
export class SchedulingModule {}
