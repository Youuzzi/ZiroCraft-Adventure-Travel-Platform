import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { HealthModule } from './modules/health/health.module.js';
import { IdentityAccessModule } from './modules/identity-access/identity-access.module.js';
import { PublicAccessModule } from './modules/public-access/public-access.module.js';
import { CrewRosterModule } from './modules/operations/crew-roster/crew-roster.module.js';
import { CrewProfilesModule } from './modules/operations/crew-profiles/crew-profiles.module.js';

@Module({
  imports: [DatabaseModule, HealthModule, IdentityAccessModule, PublicAccessModule, CrewRosterModule, CrewProfilesModule],
})
export class AppModule {}
