import { Controller, Get, Header, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../auth/session-auth.guard.js';
import { RequirePermissions } from '../authorization/permissions.decorator.js';
import { PermissionsGuard } from '../authorization/permissions.guard.js';
import { AuditReadService, type AuditEventFilters } from './audit-read.service.js';

@Controller('admin/audit-events')
@UseGuards(SessionAuthGuard, PermissionsGuard)
@RequirePermissions('audit.read')
export class AuditReadController {
  constructor(private readonly audit: AuditReadService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query() query: AuditEventFilters) {
    return this.audit.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.audit.get(id) };
  }
}
