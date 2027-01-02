import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import {
  CancelDepartureDto,
  OfferReplacementDepartureDto,
  RecordDepartureCancellationVerificationDto,
  RecordDepartureCancellationChoiceDto,
} from './departure-cancellation.dto.js';
import { DepartureCancellationService } from './departure-cancellation.service.js';
import { DepartureCancellationRemedyService } from './departure-cancellation-remedy.service.js';

@Controller('admin/scheduling/departures')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class DepartureCancellationController {
  constructor(
    private readonly cancellations: DepartureCancellationService,
    private readonly remedies: DepartureCancellationRemedyService,
  ) {}

  @Post(':departureId/cancel')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequirePermissions('scheduling.departure.cancel')
  @RequireStepUp(300)
  cancelDeparture(
    @Param('departureId') departureId: string,
    @Body() body: CancelDepartureDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.cancellations.cancelDeparture(
      departureId,
      body,
      idempotencyKey,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Get(':departureId/cancellation')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('scheduling.departure.read')
  getCancellation(@Param('departureId') departureId: string) {
    return this.cancellations.getCancellation(departureId);
  }

  @Post('cancellations/:eventId/participants/:participantReference/verification')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequirePermissions('scheduling.departure.cancel')
  @RequireStepUp(300)
  recordParticipantVerification(
    @Param('eventId') eventId: string,
    @Param('participantReference') participantReference: string,
    @Body() body: RecordDepartureCancellationVerificationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.remedies.recordVerification(
      eventId,
      participantReference,
      body,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('cancellations/:eventId/participants/:participantReference/replacement-offer')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequirePermissions('scheduling.departure.cancel')
  @RequireStepUp(300)
  offerReplacement(
    @Param('eventId') eventId: string,
    @Param('participantReference') participantReference: string,
    @Body() body: OfferReplacementDepartureDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.remedies.offer(
      eventId,
      participantReference,
      body,
      idempotencyKey,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post('cancellations/:eventId/participants/:participantReference/choice')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequirePermissions('scheduling.departure.cancel')
  @RequireStepUp(300)
  recordChoice(
    @Param('eventId') eventId: string,
    @Param('participantReference') participantReference: string,
    @Body() body: RecordDepartureCancellationChoiceDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.remedies.recordChoice(
      eventId,
      participantReference,
      body,
      idempotencyKey,
      user.userId,
      auditRequestContext(request),
    );
  }
}
