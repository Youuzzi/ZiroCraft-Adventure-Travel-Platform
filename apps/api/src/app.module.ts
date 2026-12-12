import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { HealthModule } from './modules/health/health.module.js';
import { IdentityAccessModule } from './modules/identity-access/identity-access.module.js';
import { FinanceAdjustmentModule } from './modules/finance-adjustment/finance-adjustment.module.js';

@Module({
  imports: [DatabaseModule, HealthModule, IdentityAccessModule, FinanceAdjustmentModule],
})
export class AppModule {}
