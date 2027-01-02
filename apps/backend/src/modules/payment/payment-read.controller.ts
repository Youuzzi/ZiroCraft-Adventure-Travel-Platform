import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { PaymentReadService } from './payment-read.service.js';

@Controller()
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class PaymentReadController {
  constructor(private readonly payments: PaymentReadService) {}

  @Get('admin/payments/transactions')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.transaction.read')
  listTransactions(
    @Query()
    query: {
      bookingId?: string;
      obligationId?: string;
      stage?: string;
      provider?: string;
      from?: string;
      to?: string;
      page?: string;
      pageSize?: string;
    },
    @Req() request: ApiRequest,
  ) {
    return this.payments.listTransactions(query, this.actor(request), auditRequestContext(request));
  }

  @Get('admin/payments/transactions/:transactionId')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.transaction.read')
  transactionDetail(@Param('transactionId') id: string, @Req() request: ApiRequest) {
    return this.payments.transactionDetail(id, this.actor(request), auditRequestContext(request));
  }

  @Get('admin/payments/obligations/by-booking/:bookingReference')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.obligation.read')
  obligationDetailByBookingReference(
    @Param('bookingReference') bookingReference: string,
    @Req() request: ApiRequest,
  ) {
    return this.payments.obligationDetailByBookingReference(
      bookingReference,
      this.actor(request),
      auditRequestContext(request),
    );
  }

  @Get('admin/payments/obligations/:obligationId')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.obligation.read')
  obligationDetail(@Param('obligationId') id: string, @Req() request: ApiRequest) {
    return this.payments.obligationDetail(id, this.actor(request), auditRequestContext(request));
  }

  @Get('admin/bookings/payment-allocations/by-reference/:bookingReference')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.allocation.read')
  bookingAllocationsByReference(
    @Param('bookingReference') bookingReference: string,
    @Req() request: ApiRequest,
  ) {
    return this.payments.bookingAllocationsByReference(
      bookingReference,
      this.actor(request),
      auditRequestContext(request),
    );
  }

  @Get('admin/bookings/:bookingId/payment-allocations')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie, Origin')
  @RequirePermissions('payment.allocation.read')
  bookingAllocations(@Param('bookingId') id: string, @Req() request: ApiRequest) {
    return this.payments.bookingAllocations(id, this.actor(request), auditRequestContext(request));
  }

  private actor(request: ApiRequest): string {
    const actorUserId = request.auth?.userId;
    if (!actorUserId) throw new ForbiddenException({ code: 'AUTHENTICATED_ACTOR_REQUIRED' });
    return actorUserId;
  }
}
