import { Controller, Get, Header, Param, Query, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { BookingReadService, type BookingReadFilters } from './admin-read.service.js';

@Controller('admin/bookings')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class BookingReadController {
  constructor(private readonly bookings: BookingReadService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('booking.read')
  list(@Query() query: BookingReadFilters) {
    return this.bookings.list(query);
  }

  @Get(':bookingId')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('booking.read')
  detail(@Param('bookingId') bookingId: string) {
    return this.bookings.detail(bookingId);
  }
}
