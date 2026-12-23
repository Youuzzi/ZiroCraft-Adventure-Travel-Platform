import { Module } from '@nestjs/common';
import { MidtransService } from './midtrans.service.js';
import { PaymentObligationService } from './payment-obligation.service.js';

@Module({
  providers: [PaymentObligationService, MidtransService],
  exports: [PaymentObligationService, MidtransService],
})
export class PaymentModule {}
