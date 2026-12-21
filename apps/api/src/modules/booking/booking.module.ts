import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { SchedulingModule } from '../scheduling/scheduling.module.js';
import { CheckoutContextController } from './checkout-context.controller.js';
import { CheckoutContextService } from './checkout-context.service.js';
import { BookingPriceCalculator } from './booking-price-calculator.js';

@Module({
  imports: [IdentityAccessModule, SchedulingModule],
  controllers: [CheckoutContextController],
  providers: [CheckoutContextService, BookingPriceCalculator],
  exports: [CheckoutContextService, BookingPriceCalculator],
})
export class BookingModule {}
