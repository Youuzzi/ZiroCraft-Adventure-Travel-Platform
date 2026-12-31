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
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { CreateBookingRescheduleDto } from './reschedule.dto.js';
import { BookingRescheduleService } from './reschedule.service.js';

@Controller('admin/bookings/:bookingId')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class BookingRescheduleController {
  constructor(private readonly reschedules: BookingRescheduleService) {}

  @Get('reschedule-eligibility')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('booking.read')
  getEligibility(@Param('bookingId') bookingId: string) {
    return this.reschedules.getEligibility(bookingId);
  }

  @Post('reschedules')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequirePermissions('booking.reschedule.manage')
  @RequireStepUp(300)
  createRequest(
    @Param('bookingId') bookingId: string,
    @Body() body: CreateBookingRescheduleDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: ApiRequest,
  ) {
    if (!request.auth?.userId) throw new UnauthorizedException('Authentication required');
    return this.reschedules.createRequest(
      bookingId,
      body,
      idempotencyKey,
      request.auth.userId,
      auditRequestContext(request),
    );
  }

  @Post('reschedules/:requestReference/execute')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.OK)
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequirePermissions('booking.reschedule.manage')
  @RequireStepUp(300)
  executeRequest(
    @Param('bookingId') bookingId: string,
    @Param('requestReference') requestReference: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: ApiRequest,
  ) {
    if (!request.auth?.userId) throw new Error('AUTHENTICATED_ADMIN_REQUIRED');
    return this.reschedules.executeRequest(
      bookingId,
      requestReference,
      idempotencyKey,
      request.auth.userId,
      auditRequestContext(request),
    );
  }
}
