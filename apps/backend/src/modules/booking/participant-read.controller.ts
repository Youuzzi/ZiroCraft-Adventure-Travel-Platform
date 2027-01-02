import { Controller, ForbiddenException, Get, Header, Query, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { ParticipantReadService, type ParticipantReadFilters } from './participant-read.service.js';

@Controller('admin/participants')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class ParticipantReadController {
  constructor(private readonly participants: ParticipantReadService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('participant.read')
  async list(
    @Req() request: ApiRequest,
    @Query() query: ParticipantReadFilters,
    @Query('nameOnly') nameOnly: string | undefined,
  ) {
    const actorUserId = request.auth?.userId;
    if (!actorUserId || !request.auth) {
      throw new ForbiddenException({ code: 'AUTHENTICATED_ACTOR_REQUIRED' });
    }
    const includePii =
      (request.auth.isOwner === true && request.auth.mfaEnabled) ||
      request.auth.permissions.includes('participant.pii.read');
    return this.participants.list(actorUserId, includePii, query, auditRequestContext(request), {
      includePhone: nameOnly !== 'true',
    });
  }
}
