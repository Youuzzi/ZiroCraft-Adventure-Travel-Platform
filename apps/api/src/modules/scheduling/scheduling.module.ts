import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { DepartureManagementController } from './departure-management.controller.js';
import { DepartureManagementService } from './departure-management.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [DepartureManagementController],
  providers: [DepartureManagementService],
})
export class SchedulingModule {}
