import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../../identity-access/identity-access.module.js';
import { CrewRosterController } from './crew-roster.controller.js';
import { CrewRosterService } from './crew-roster.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [CrewRosterController],
  providers: [CrewRosterService],
})
export class CrewRosterModule {}
