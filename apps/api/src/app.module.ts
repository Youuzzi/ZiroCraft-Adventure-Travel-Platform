import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { HealthModule } from './modules/health/health.module.js';
import { IdentityAccessModule } from './modules/identity-access/identity-access.module.js';
import { PublicAccessModule } from './modules/public-access/public-access.module.js';
import { PaymentExceptionsModule } from './modules/payment-exceptions/payment-exceptions.module.js';

@Module({
  imports: [DatabaseModule, HealthModule, IdentityAccessModule, PublicAccessModule, PaymentExceptionsModule],
})
export class AppModule {}
