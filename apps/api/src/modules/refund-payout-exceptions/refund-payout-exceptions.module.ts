import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { RefundPayoutExceptionsController } from './refund-payout-exceptions.controller.js';
import { RefundPayoutExceptionsService } from './refund-payout-exceptions.service.js';
import { MediaModule } from '../media/media.module.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [RefundPayoutExceptionsController],
  providers: [RefundPayoutExceptionsService],
})
export class RefundPayoutExceptionsModule {}
