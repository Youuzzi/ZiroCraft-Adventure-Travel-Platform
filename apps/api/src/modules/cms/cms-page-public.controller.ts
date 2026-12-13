import { Controller, Get, Header, Param } from '@nestjs/common';
import { CmsPageService } from './cms-page.service.js';

@Controller('public/pages')
export class CmsPagePublicController {
  constructor(private readonly pages: CmsPageService) {}

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async get(@Param('slug') slug: string) {
    return { data: await this.pages.getPublicPage(slug) };
  }
}
