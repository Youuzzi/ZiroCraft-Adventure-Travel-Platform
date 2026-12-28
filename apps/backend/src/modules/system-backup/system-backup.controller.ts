import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { createReadStream } from 'node:fs';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { SystemBackupReasonDto } from './system-backup.dto.js';
import { SystemBackupService } from './system-backup.service.js';

@Controller('admin/system-backups')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class SystemBackupController {
  constructor(private readonly backups: SystemBackupService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('system.backup.read')
  async list(
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
  ) {
    return this.backups.list(limit, offset);
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequirePermissions('system.backup.create')
  @RequireStepUp(300)
  async create(
    @Body() body: SystemBackupReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return {
      data: await this.backups.create(body.reason, key, user.userId, auditRequestContext(request)),
    };
  }

  @Post(':id/recover')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequirePermissions('system.backup.create')
  @RequireStepUp(300)
  async recover(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SystemBackupReasonDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.backups.recover(id, body.reason, user.userId, auditRequestContext(request));
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('system.backup.read')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.backups.get(id);
  }

  @Post(':id/download')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Type', 'application/octet-stream')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequirePermissions('system.backup.download')
  @RequireStepUp(300)
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SystemBackupReasonDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const file = await this.backups.download(
      id,
      body.reason,
      user.userId,
      auditRequestContext(request),
    );
    return new StreamableFile(createReadStream(file.path), {
      type: 'application/octet-stream',
      length: file.size,
      disposition: 'attachment; filename="' + file.filename + '"',
    });
  }
}
