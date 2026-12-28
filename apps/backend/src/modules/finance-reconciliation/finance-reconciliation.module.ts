import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceReconciliationController } from './reconciliation.controller.js';
import { FinanceReconciliationService } from './reconciliation.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceReconciliationController],
  providers: [FinanceReconciliationService],
})
export class FinanceReconciliationModule {}
