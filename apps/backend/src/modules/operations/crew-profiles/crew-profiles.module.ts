import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../../identity-access/identity-access.module.js';
import { CrewProfilesController } from './crew-profiles.controller.js';
import { CrewProfilesService } from './crew-profiles.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [CrewProfilesController],
  providers: [CrewProfilesService],
})
export class CrewProfilesModule {}
