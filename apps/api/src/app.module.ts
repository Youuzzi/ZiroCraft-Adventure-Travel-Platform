import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [DatabaseModule, HealthModule],
})
export class AppModule {}
