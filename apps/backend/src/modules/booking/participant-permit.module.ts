import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { BookingModule } from './booking.module.js';
import { ParticipantPermitController } from './participant-permit.controller.js';
import { ParticipantPermitService } from './participant-permit.service.js';

@Module({
  imports: [IdentityAccessModule, BookingModule],
  controllers: [ParticipantPermitController],
  providers: [ParticipantPermitService],
})
export class ParticipantPermitModule {}
