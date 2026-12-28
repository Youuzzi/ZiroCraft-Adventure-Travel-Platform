import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { TravelProductPublicService } from './travel-product-public.service.js';

@Controller('public/travel-products')
export class TravelProductPublicController {
  constructor(private readonly products: TravelProductPublicService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Query('search') search: string | undefined,
    @Query('participationType') participationType: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const result = await this.products.list({
      ...(search !== undefined ? { search } : {}),
      ...(participationType !== undefined ? { participationType } : {}),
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
    return { data: await this.products.getBySlug(slug), meta: { requestId: request.requestId } };
  }
}
