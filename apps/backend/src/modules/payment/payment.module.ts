import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { PublicAccessModule } from '../public-access/public-access.module.js';
import { SchedulingModule } from '../scheduling/scheduling.module.js';
import { MediaModule } from '../media/media.module.js';
import { RefundCommandsModule } from './refund-commands.module.js';
import { RefundPayoutController } from './refund-payout.controller.js';
import { RefundPayoutService } from './refund-payout.service.js';
import { MidtransWebhookController } from './midtrans-webhook.controller.js';
import { MidtransService } from './midtrans.service.js';
import { PaymentAttemptAdminController } from './attempt-admin.controller.js';
import { PaymentAttemptController } from './attempt.controller.js';
import { PaymentAttemptService } from './attempt.service.js';
import { PaymentH3ForfeitureWorker } from './h3-forfeiture.worker.js';
import { PaymentAllocationService } from './allocation.service.js';
import { PaymentObligationService } from './obligation.service.js';
import { RefundCreationController } from './refund-creation.controller.js';
import { RefundCreationService } from './refund-creation.service.js';
import { RefundDecisionController } from './refund-decision.controller.js';
import { RefundDecisionService } from './refund-decision.service.js';
import { PaymentReadController } from './payment-read.controller.js';
import { PaymentReadService } from './payment-read.service.js';

@Module({
  imports: [
    DatabaseModule,
    IdentityAccessModule,
    OutboxModule,
    PublicAccessModule,
    SchedulingModule,
    MediaModule,
    RefundCommandsModule,
  ],
  controllers: [
    PaymentAttemptController,
    PaymentAttemptAdminController,
    MidtransWebhookController,
    RefundCreationController,
    RefundDecisionController,
    RefundPayoutController,
    PaymentReadController,
  ],
  providers: [
    PaymentObligationService,
    MidtransService,
    PaymentAllocationService,
    PaymentAttemptService,
    PaymentH3ForfeitureWorker,
    RefundCreationService,
    RefundDecisionService,
    RefundPayoutService,
    PaymentReadService,
  ],
  exports: [
    PaymentObligationService,
    MidtransService,
    PaymentAllocationService,
    PaymentAttemptService,
    PaymentH3ForfeitureWorker,
  ],
})
export class PaymentModule {}
