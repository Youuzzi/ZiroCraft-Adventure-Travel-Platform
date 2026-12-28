import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { TeamMemberProfilePublicService } from './team-profile-public.service.js';

@Controller('public/team-members')
export class TeamMemberProfilePublicController {
  constructor(private readonly profiles: TeamMemberProfilePublicService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('category') category: string | undefined,
    @Req() request: ApiRequest,
  ) {
    const result = await this.profiles.publicList({ page, pageSize, category });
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
  async detail(@Param('slug') slug: string, @Req() request: ApiRequest) {
    return { data: await this.profiles.publicDetail(slug), meta: { requestId: request.requestId } };
  }
}
