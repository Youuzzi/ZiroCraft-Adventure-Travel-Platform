import { Controller, Get, Header, Param, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { ApiRequest } from '../../common/request-context.js';
import { CmsPageService } from './cms-page.service.js';

@Controller('public/pages')
export class CmsPagePublicController {
  constructor(private readonly pages: CmsPageService) {}

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async get(
    @Param('slug') slug: string,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.pages.getPublicPage(slug);
    if ('redirectTo' in data) {
      response.status(308).setHeader('Location', data.redirectTo);
      return undefined;
    }
    return { data, meta: { requestId: request.requestId } };
  }
}
