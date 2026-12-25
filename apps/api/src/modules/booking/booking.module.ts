import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { SchedulingModule } from '../scheduling/scheduling.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { PublicAccessModule } from '../public-access/public-access.module.js';
import { CheckoutContextController } from './checkout-context.controller.js';
import { CreateBookingController } from './create-booking.controller.js';
import { CreateBookingService } from './create-booking.service.js';
import { BookingReadController } from './booking-read.controller.js';
import { BookingReadService } from './booking-read.service.js';
import { CheckoutContextService } from './checkout-context.service.js';
import { BookingPriceCalculator } from './booking-price-calculator.js';
import { BookingPriceSnapshotService } from './booking-price-snapshot.service.js';
import { ParticipantPiiEncryptionService } from './security/participant-pii-encryption.service.js';
import { BookingRescheduleController } from './booking-reschedule.controller.js';
import { BookingRescheduleService } from './booking-reschedule.service.js';
import { BookingCancellationController } from './booking-cancellation.controller.js';
import { BookingCancellationService } from './booking-cancellation.service.js';
import { ParticipantPaymentReminderController } from './participant-payment-reminder.controller.js';
import { ParticipantPaymentReminderService } from './participant-payment-reminder.service.js';
import { ParticipantReadController } from './participant-read.controller.js';
import { ParticipantReadService } from './participant-read.service.js';
import { WhatsAppRecipientProtectionService } from '../whatsapp/whatsapp-recipient-protection.service.js';

@Module({
  imports: [IdentityAccessModule, SchedulingModule, PaymentModule, OutboxModule, PublicAccessModule],
  controllers: [CheckoutContextController, CreateBookingController, BookingReadController, BookingRescheduleController, BookingCancellationController, ParticipantPaymentReminderController, ParticipantReadController],
  providers: [CheckoutContextService, CreateBookingService, BookingReadService, BookingRescheduleService, BookingCancellationService, BookingPriceCalculator, BookingPriceSnapshotService, ParticipantPiiEncryptionService, WhatsAppRecipientProtectionService, ParticipantPaymentReminderService, ParticipantReadService],
  exports: [CheckoutContextService, CreateBookingService, BookingPriceCalculator, BookingPriceSnapshotService, ParticipantPiiEncryptionService],
})
export class BookingModule {}
