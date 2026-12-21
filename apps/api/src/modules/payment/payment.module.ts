import { Module } from '@nestjs/common';
import { PaymentObligationService } from './payment-obligation.service.js';

@Module({
  providers: [PaymentObligationService],
  exports: [PaymentObligationService],
})
export class PaymentModule {}
