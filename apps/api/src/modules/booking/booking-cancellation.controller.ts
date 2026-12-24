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
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { BookingCancellationService } from './booking-cancellation.service.js';
import { CreateBookingCancellationRequestDto } from './booking-cancellation.dto.js';

@Controller('admin/bookings/:bookingId')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class BookingCancellationController {
  constructor(private readonly cancellations: BookingCancellationService) {}

  @Post('cancellation-requests')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequirePermissions('booking.cancellation.create')
  createRequest(
    @Param('bookingId') bookingId: string,
    @Body() body: CreateBookingCancellationRequestDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: ApiRequest,
  ) {
    if (!request.auth?.userId) throw new UnauthorizedException('Authentication required');
    return this.cancellations.createRequest(
      bookingId, body, idempotencyKey, request.auth.userId, auditRequestContext(request),
    );
  }

  @Get('cancellation-requests')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('booking.cancellation.review')
  listRequests(
    @Param('bookingId') bookingId: string,
    @Query('scopeType') scopeType?: string,
    @Query('participantReference') participantReference?: string,
  ) {
    return this.cancellations.listRequests(bookingId, {
      ...(scopeType !== undefined ? { scopeType } : {}),
      ...(participantReference !== undefined ? { participantReference } : {}),
    });
  }
}
