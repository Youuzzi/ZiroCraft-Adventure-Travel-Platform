import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MediaModule } from '../media/media.module.js';
import { CmsMediaController } from './media.controller.js';
import { CmsPagePublicController } from './page-public.controller.js';
import { CmsPageAdminController } from './page-admin.controller.js';
import { CmsPageService } from './page.service.js';
import { CmsTemplateRegistry } from './template.registry.js';
import { TeamMemberProfileAdminController } from './team-profile-admin.controller.js';
import { TeamMemberProfilePublicController } from './team-profile-public.controller.js';
import { TeamMemberProfileService } from './team-profile.service.js';
import { TeamMemberProfilePublicService } from './team-profile-public.service.js';
import { CmsSourceController } from './source.controller.js';
import { CmsSourceService } from './source.service.js';
import { SiteConfigurationRegistry } from './site-configuration.registry.js';
import { SiteConfigurationService } from './site-configuration.service.js';
import { CmsStarterProvisioningService } from './starter-provisioning.service.js';
import { SiteConfigurationAdminController } from './site-configuration-admin.controller.js';
import { SiteConfigurationPublicController } from './site-configuration-public.controller.js';

@Module({
  imports: [IdentityAccessModule, MediaModule],
  controllers: [
    CmsMediaController,
    CmsPageAdminController,
    CmsPagePublicController,
    CmsSourceController,
    SiteConfigurationAdminController,
    SiteConfigurationPublicController,
    TeamMemberProfileAdminController,
    TeamMemberProfilePublicController,
  ],
  providers: [
    CmsPageService,
    CmsTemplateRegistry,
    CmsSourceService,
    SiteConfigurationRegistry,
    SiteConfigurationService,
    CmsStarterProvisioningService,
    TeamMemberProfileService,
    TeamMemberProfilePublicService,
  ],
})
export class CmsModule {}
