import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceAdjustmentController } from './finance-adjustment.controller.js';
import { FinanceAdjustmentService } from './finance-adjustment.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceAdjustmentController],
  providers: [FinanceAdjustmentService],
})
export class FinanceAdjustmentModule {}
