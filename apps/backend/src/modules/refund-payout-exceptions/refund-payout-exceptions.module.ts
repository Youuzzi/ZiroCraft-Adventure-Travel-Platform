import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { RefundPayoutExceptionsController } from './exceptions.controller.js';
import { RefundPayoutExceptionsService } from './exceptions.service.js';
import { MediaModule } from '../media/media.module.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [RefundPayoutExceptionsController],
  providers: [RefundPayoutExceptionsService],
})
export class RefundPayoutExceptionsModule {}
