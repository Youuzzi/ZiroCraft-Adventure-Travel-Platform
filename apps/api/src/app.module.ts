import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { HealthModule } from './modules/health/health.module.js';
import { IdentityAccessModule } from './modules/identity-access/identity-access.module.js';

@Module({
  imports: [DatabaseModule, HealthModule, IdentityAccessModule],
})
export class AppModule {}
