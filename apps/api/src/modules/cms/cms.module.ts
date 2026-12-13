import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CmsMediaController } from './cms-media.controller.js';
import { TeamMemberProfileAdminController } from './team-member-profile-admin.controller.js';
import { TeamMemberProfilePublicController } from './team-member-profile-public.controller.js';
import { TeamMemberProfileService } from './team-member-profile.service.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [CmsMediaController, TeamMemberProfileAdminController, TeamMemberProfilePublicController],
  providers: [TeamMemberProfileService],
})
export class CmsModule {}
