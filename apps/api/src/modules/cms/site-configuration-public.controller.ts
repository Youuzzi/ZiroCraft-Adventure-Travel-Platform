import { Controller, Get, Header, Req } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { SiteConfigurationService } from './site-configuration.service.js';

@Controller('public/site')
export class SiteConfigurationPublicController {
  constructor(private readonly site: SiteConfigurationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async get(@Req() request: ApiRequest) {
    return { data: await this.site.getPublic(), meta: { requestId: request.requestId } };
  }
}
