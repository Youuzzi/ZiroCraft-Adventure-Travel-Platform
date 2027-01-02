import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { DepartureManagementController } from './departure-management.controller.js';
import { DepartureManagementService } from './departure-management.service.js';
import { DeparturePublicController } from './departure-public.controller.js';
import { DeparturePublicService } from './departure-public.service.js';
import { CapacityAllocationService } from './capacity-allocation.service.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { DepartureCancellationController } from './departure-cancellation.controller.js';
import { DepartureCancellationService } from './departure-cancellation.service.js';
import { DepartureCancellationRemedyService } from './departure-cancellation-remedy.service.js';
import { PaymentAllocationService } from '../payment/allocation.service.js';

@Module({
  imports: [IdentityAccessModule, OutboxModule],
  controllers: [
    DepartureManagementController,
    DepartureCancellationController,
    DeparturePublicController,
  ],
  providers: [
    DepartureManagementService,
    DepartureCancellationService,
    DepartureCancellationRemedyService,
    DeparturePublicService,
    CapacityAllocationService,
    PaymentAllocationService,
  ],
  exports: [DeparturePublicService, CapacityAllocationService],
})
export class SchedulingModule {}
