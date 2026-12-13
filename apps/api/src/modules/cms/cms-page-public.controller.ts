import { Controller, Get, Header, Param, Req } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { CmsPageService } from './cms-page.service.js';

@Controller('public/pages')
export class CmsPagePublicController {
  constructor(private readonly pages: CmsPageService) {}

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async get(@Param('slug') slug: string, @Req() request: ApiRequest) {
    return {
      data: await this.pages.getPublicPage(slug),
      meta: { requestId: request.requestId },
    };
  }
}
