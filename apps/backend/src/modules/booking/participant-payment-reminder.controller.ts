import { Controller, ForbiddenException, Get, Header, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { ParticipantPaymentReminderService } from './participant-payment-reminder.service.js';

@Controller('admin/payment-reminders')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class ParticipantPaymentReminderController {
  constructor(private readonly reminders: ParticipantPaymentReminderService) {}

  @Get('h3')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('participant.pii.read')
  async listH3Reminders(@Req() request: ApiRequest) {
    const actorUserId = request.auth?.userId;
    if (!actorUserId) throw new ForbiddenException({ code: 'AUTHENTICATED_ACTOR_REQUIRED' });
    return this.reminders.list(actorUserId, auditRequestContext(request));
  }
}
