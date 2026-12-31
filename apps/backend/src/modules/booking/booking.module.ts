import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { SchedulingModule } from '../scheduling/scheduling.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { PublicAccessModule } from '../public-access/public-access.module.js';
import { CheckoutContextController } from './checkout-context.controller.js';
import { CreateBookingController } from './create.controller.js';
import { CreateBookingService } from './create.service.js';
import { BookingReadController } from './admin-read.controller.js';
import { BookingReadService } from './admin-read.service.js';
import { CheckoutContextService } from './checkout-context.service.js';
import { BookingPriceCalculator } from './price-calculator.js';
import { BookingPriceSnapshotService } from './price-snapshot.service.js';
import { ParticipantPiiEncryptionService } from './security/participant-pii-encryption.service.js';
import { BookingPiiNameSearchService } from './security/booking-pii-name-search.service.js';
import { BookingRescheduleController } from './reschedule.controller.js';
import { BookingRescheduleService } from './reschedule.service.js';
import { BookingCancellationController } from './cancellation.controller.js';
import { BookingCancellationService } from './cancellation.service.js';
import { ParticipantPaymentReminderController } from './participant-payment-reminder.controller.js';
import { ParticipantPaymentReminderService } from './participant-payment-reminder.service.js';
import { ParticipantReadController } from './participant-read.controller.js';
import { ParticipantReadService } from './participant-read.service.js';
import { BookingPublicReadController } from './public-read.controller.js';
import { BookingPublicReadService } from './public-read.service.js';
import { WhatsAppRecipientProtectionService } from '../whatsapp/recipient-protection.service.js';

@Module({
  imports: [
    IdentityAccessModule,
    SchedulingModule,
    PaymentModule,
    OutboxModule,
    PublicAccessModule,
  ],
  controllers: [
    CheckoutContextController,
    CreateBookingController,
    BookingReadController,
    BookingRescheduleController,
    BookingCancellationController,
    ParticipantPaymentReminderController,
    ParticipantReadController,
    BookingPublicReadController,
  ],
  providers: [
    CheckoutContextService,
    CreateBookingService,
    BookingReadService,
    BookingRescheduleService,
    BookingCancellationService,
    BookingPriceCalculator,
    BookingPriceSnapshotService,
    ParticipantPiiEncryptionService,
    BookingPiiNameSearchService,
    WhatsAppRecipientProtectionService,
    ParticipantPaymentReminderService,
    ParticipantReadService,
    BookingPublicReadService,
  ],
  exports: [
    CheckoutContextService,
    CreateBookingService,
    BookingPriceCalculator,
    BookingPriceSnapshotService,
    ParticipantPiiEncryptionService,
    BookingPiiNameSearchService,
  ],
})
export class BookingModule {}
