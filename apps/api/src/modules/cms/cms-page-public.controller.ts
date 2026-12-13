import { Controller, Get, Header, Param, Redirect, Req } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { CmsPageService } from './cms-page.service.js';

@Controller('public/pages')
export class CmsPagePublicController {
  constructor(private readonly pages: CmsPageService) {}

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  @Redirect()
  async get(@Param('slug') slug: string, @Req() request: ApiRequest) {
    const data = await this.pages.getPublicPage(slug);
    if ('redirectTo' in data) return { url: data.redirectTo, statusCode: 308 };
    return { data, meta: { requestId: request.requestId } };
  }
}
