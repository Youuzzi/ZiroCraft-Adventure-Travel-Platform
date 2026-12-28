import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../../common/request-context.js';
import { auditRequestContext } from '../../../common/request-context.js';
import { CurrentUser } from '../../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../../identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../../identity-access/security/csrf.guard.js';
import { CreateCrewProfileDto } from './dto/create.dto.js';
import { DeactivateCrewProfileDto } from './dto/deactivate.dto.js';
import { UpdateCrewProfileDto } from './dto/update.dto.js';
import { CrewProfilesService } from './crew-profiles.service.js';

@Controller('admin/crew')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CrewProfilesController {
  constructor(private readonly crewProfiles: CrewProfilesService) {}

  @Get()
  @RequirePermissions('crew.read')
  list(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.crewProfiles.list(status, search, Number(limit ?? 50), Number(offset ?? 0));
  }

  @Get(':crewProfileId/private-contact')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('crew.pii.read')
  privateContact(
    @Param('crewProfileId', ParseUUIDPipe) id: string,
    @Query('departureId', ParseUUIDPipe) departureId: string,
    @Query('reason') reason: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.crewProfiles.readPrivateContact(
      id,
      departureId,
      reason,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post()
  @UseGuards(CsrfGuard)
  @RequirePermissions('crew.manage')
  create(
    @Body() body: CreateCrewProfileDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.crewProfiles.create(body, key, user.userId, auditRequestContext(request));
  }

  @Put(':crewProfileId')
  @UseGuards(CsrfGuard)
  @RequirePermissions('crew.manage')
  update(
    @Param('crewProfileId', ParseUUIDPipe) id: string,
    @Body() body: UpdateCrewProfileDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.crewProfiles.update(id, body, key, user.userId, auditRequestContext(request));
  }

  @Post(':crewProfileId/deactivate')
  @UseGuards(CsrfGuard)
  @RequirePermissions('crew.manage')
  deactivate(
    @Param('crewProfileId', ParseUUIDPipe) id: string,
    @Body() body: DeactivateCrewProfileDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.crewProfiles.deactivate(
      id,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }
}
