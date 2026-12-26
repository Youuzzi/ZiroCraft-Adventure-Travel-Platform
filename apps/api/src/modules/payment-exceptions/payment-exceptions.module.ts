import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { PaymentExceptionsController } from './payment-exceptions.controller.js';
import { PaymentExceptionsService } from './payment-exceptions.service.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [PaymentExceptionsController],
  providers: [PaymentExceptionsService],
})
export class PaymentExceptionsModule {}
