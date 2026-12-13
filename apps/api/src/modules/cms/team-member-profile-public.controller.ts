import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { TeamMemberProfileService } from './team-member-profile.service.js';

@Controller('public/team-members')
export class TeamMemberProfilePublicController {
  constructor(private readonly profiles: TeamMemberProfileService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('category') category: string | undefined,
  ) {
    return this.profiles.publicList({ page, pageSize, category });
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  detail(@Param('slug') slug: string) {
    return this.profiles.publicDetail(slug);
  }
}
