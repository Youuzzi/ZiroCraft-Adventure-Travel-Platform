import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { RefundPayoutExceptionsController } from './refund-payout-exceptions.controller.js';
import { RefundPayoutExceptionsService } from './refund-payout-exceptions.service.js';
import { RefundProofStorageGateway } from './refund-proof-storage.gateway.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [RefundPayoutExceptionsController],
  providers: [RefundPayoutExceptionsService, RefundProofStorageGateway],
})
export class RefundPayoutExceptionsModule {}
