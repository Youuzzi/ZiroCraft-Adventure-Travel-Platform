import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceAdjustmentController } from './controller.js';
import { FinanceAdjustmentService } from './service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceAdjustmentController],
  providers: [FinanceAdjustmentService],
})
export class FinanceAdjustmentModule {}
