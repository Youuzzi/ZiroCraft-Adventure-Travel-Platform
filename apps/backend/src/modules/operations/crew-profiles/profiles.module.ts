import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../../identity-access/identity-access.module.js';
import { CrewProfilesController } from './profiles.controller.js';
import { CrewProfilesService } from './profiles.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [CrewProfilesController],
  providers: [CrewProfilesService],
})
export class CrewProfilesModule {}
