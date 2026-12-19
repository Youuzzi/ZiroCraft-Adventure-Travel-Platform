import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CmsMediaController } from './cms-media.controller.js';
import { CmsPagePublicController } from './cms-page-public.controller.js';
import { CmsPageAdminController } from './cms-page-admin.controller.js';
import { CmsPageService } from './cms-page.service.js';
import { CmsTemplateRegistry } from './cms-template.registry.js';
import { TeamMemberProfileAdminController } from './team-member-profile-admin.controller.js';
import { TeamMemberProfilePublicController } from './team-member-profile-public.controller.js';
import { TeamMemberProfileService } from './team-member-profile.service.js';
import { CmsSourceController } from './cms-source.controller.js';
import { CmsSourceService } from './cms-source.service.js';
import { SiteConfigurationRegistry } from './site-configuration.registry.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [CmsMediaController, CmsPageAdminController, CmsPagePublicController, CmsSourceController, TeamMemberProfileAdminController, TeamMemberProfilePublicController],
  providers: [CmsPageService, CmsTemplateRegistry, CmsSourceService, SiteConfigurationRegistry, TeamMemberProfileService],
})
export class CmsModule {}
