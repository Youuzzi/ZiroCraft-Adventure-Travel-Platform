import { Controller, Get, Header, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { SiteConfigurationService } from './site-configuration.service.js';

@Controller('admin/cms/site-configuration')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class SiteConfigurationAdminController {
  constructor(private readonly site: SiteConfigurationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.site_configuration.read')
  async get(@Req() request: ApiRequest) {
    return { data: await this.site.getAdmin(), meta: { requestId: request.requestId } };
  }
}
