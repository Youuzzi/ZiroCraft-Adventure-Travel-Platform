import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { FinanceOverviewController } from './finance-overview.controller.js';
import { FinanceOverviewService } from './finance-overview.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [FinanceOverviewController],
  providers: [FinanceOverviewService],
})
export class FinanceOverviewModule {}
