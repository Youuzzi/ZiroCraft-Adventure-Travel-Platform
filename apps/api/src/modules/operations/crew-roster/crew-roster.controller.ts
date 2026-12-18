import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
import { CreateCrewRosterEntryDto } from './dto/create-crew-roster-entry.dto.js';
import { UpdateCrewRosterEntryDto } from './dto/update-crew-roster-entry.dto.js';
import { CrewRosterService } from './crew-roster.service.js';

@Controller('admin/operations/departures/:departureId/crew-roster')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CrewRosterController {
  constructor(private readonly crewRoster: CrewRosterService) {}

  @Get()
  @RequirePermissions('operations.crew.roster.read')
  list(@Param('departureId', ParseUUIDPipe) departureId: string) {
    return this.crewRoster.list(departureId);
  }

  @Post()
  @UseGuards(CsrfGuard)
  @RequirePermissions('operations.crew.roster.manage')
  create(
    @Param('departureId', ParseUUIDPipe) departureId: string,
    @Body() body: CreateCrewRosterEntryDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.crewRoster.create(
      departureId,
      body,
      idempotencyKey,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Put(':entryId')
  @UseGuards(CsrfGuard)
  @RequirePermissions('operations.crew.roster.manage')
  update(
    @Param('departureId', ParseUUIDPipe) departureId: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() body: UpdateCrewRosterEntryDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.crewRoster.update(
      departureId,
      entryId,
      body,
      idempotencyKey,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Delete(':entryId')
  @UseGuards(CsrfGuard)
  @RequirePermissions('operations.crew.roster.manage')
  remove(
    @Param('departureId', ParseUUIDPipe) departureId: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.crewRoster.remove(
      departureId,
      entryId,
      idempotencyKey,
      user.userId,
      auditRequestContext(request),
    );
  }
}
