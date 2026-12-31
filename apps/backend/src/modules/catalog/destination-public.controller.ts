import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { DestinationPublicService } from './destination-public.service.js';

@Controller('public/destinations')
export class DestinationPublicController {
  constructor(private readonly destinations: DestinationPublicService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Query('search') search: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const result = await this.destinations.list({
      ...(search !== undefined ? { search } : {}),
      ...(page !== undefined ? { page } : {}),
      ...(pageSize !== undefined ? { pageSize } : {}),
    });
    return {
      data: result.items,
      meta: {
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.total,
        totalPages: Math.ceil(result.total / result.pageSize),
        requestId: request.requestId,
      },
    };
  }
  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async get(@Param('slug') slug: string, @Req() request: ApiRequest) {
    return {
      data: await this.destinations.getBySlug(slug),
      meta: { requestId: request.requestId },
    };
  }
}
