import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { SchedulingModule } from '../scheduling/scheduling.module.js';
import { CheckoutContextController } from './checkout-context.controller.js';
import { CheckoutContextService } from './checkout-context.service.js';
import { BookingPriceCalculator } from './booking-price-calculator.js';
import { BookingPriceSnapshotService } from './booking-price-snapshot.service.js';
import { ParticipantPiiEncryptionService } from './security/participant-pii-encryption.service.js';

@Module({
  imports: [IdentityAccessModule, SchedulingModule],
  controllers: [CheckoutContextController],
  providers: [CheckoutContextService, BookingPriceCalculator, BookingPriceSnapshotService, ParticipantPiiEncryptionService],
  exports: [CheckoutContextService, BookingPriceCalculator, BookingPriceSnapshotService, ParticipantPiiEncryptionService],
})
export class BookingModule {}
