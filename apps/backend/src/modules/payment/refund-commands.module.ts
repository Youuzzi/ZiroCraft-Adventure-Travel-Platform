import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { OutboxModule } from '../outbox/outbox.module.js';
import { PaymentAllocationService } from './allocation.service.js';
import { OperatorCancellationRefundCommandService } from './operator-cancellation-refund-command.service.js';

@Module({
  imports: [DatabaseModule, OutboxModule],
  providers: [PaymentAllocationService, OperatorCancellationRefundCommandService],
  exports: [OperatorCancellationRefundCommandService],
})
export class RefundCommandsModule {}
