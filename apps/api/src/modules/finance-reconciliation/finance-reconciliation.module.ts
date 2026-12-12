import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceReconciliationController } from './finance-reconciliation.controller.js';
import { FinanceReconciliationService } from './finance-reconciliation.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceReconciliationController],
  providers: [FinanceReconciliationService],
})
export class FinanceReconciliationModule {}
