import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceReconciliationController } from './controller.js';
import { FinanceReconciliationService } from './service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceReconciliationController],
  providers: [FinanceReconciliationService],
})
export class FinanceReconciliationModule {}
