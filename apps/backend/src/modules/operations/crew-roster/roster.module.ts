import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../../identity-access/identity-access.module.js';
import { CrewRosterController } from './roster.controller.js';
import { CrewRosterService } from './roster.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [CrewRosterController],
  providers: [CrewRosterService],
})
export class CrewRosterModule {}
