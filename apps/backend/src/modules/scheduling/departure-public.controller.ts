import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { DeparturePublicService } from './departure-public.service.js';

@Controller('public/departures')
export class DeparturePublicController {
  constructor(private readonly departures: DeparturePublicService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Query('travelProductId') travelProductId: string | undefined,
    @Query('packageId') packageId: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
  ) {
    return this.departures.list({
      ...(travelProductId !== undefined ? { travelProductId } : {}),
      ...(packageId !== undefined ? { packageId } : {}),
      ...(from !== undefined ? { from } : {}),
      ...(to !== undefined ? { to } : {}),
    });
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string) {
    return this.departures.get(id);
  }
}
