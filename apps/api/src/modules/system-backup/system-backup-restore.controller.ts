import {
  BadRequestException, ForbiddenException, Body, Controller, Get, Header, Headers, HttpCode, HttpStatus,
  Param, ParseUUIDPipe, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { chmod, lstat, mkdir } from 'node:fs/promises';
import { isAbsolute, join, resolve, sep } from 'node:path';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { SystemBackupReasonDto } from './system-backup.dto.js';
import { SystemBackupRestoreService, type RestoreSignoffChecklist } from './system-backup-restore.service.js';
import { SystemBackupRestoreConfirmDto, SystemBackupRestoreRollbackDto, SystemBackupRestoreSignoffDto } from './system-backup-restore.dto.js';

const configuredLimit = Number(process.env.BACKUP_MAX_UPLOAD_BYTES ?? 10 * 1024 * 1024 * 1024);
const uploadLimit = Number.isSafeInteger(configuredLimit) && configuredLimit > 0
  ? Math.min(configuredLimit, 50 * 1024 * 1024 * 1024)
  : 10 * 1024 * 1024 * 1024;

const restoreUpload = FileInterceptor('file', {
  storage: diskStorage({
    destination: (_request, _file, callback) => {
      const root = process.env.BACKUP_STORAGE_ROOT?.trim();
      if (!root || !isAbsolute(root)) {
        callback(new Error('BACKUP_STORAGE_ROOT_REQUIRED'), '');
        return;
      }
      const rootPath = resolve(root);
      const applicationRoot = resolve(process.cwd());
      if (rootPath === applicationRoot || rootPath.startsWith(applicationRoot + sep)) {
        callback(new Error('BACKUP_STORAGE_ROOT_MUST_BE_OUTSIDE_APPLICATION_RELEASE'), '');
        return;
      }
      const controlDirectory = join(rootPath, '.system-backup');
      const directory = join(controlDirectory, 'uploads');
      void (async () => {
        for (const target of [rootPath, controlDirectory, directory]) {
          await mkdir(target, { recursive: true, mode: 0o700 });
          const info = await lstat(target);
          if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('SYSTEM_BACKUP_UPLOAD_STORAGE_INVALID');
          await chmod(target, 0o700);
        }
      })().then(() => callback(null, directory))
        .catch(() => callback(new Error('SYSTEM_BACKUP_UPLOAD_STORAGE_UNAVAILABLE'), ''));
    },
    filename: (_request, _file, callback) => callback(null, randomUUID() + '.upload'),
  }),
  limits: { fileSize: uploadLimit, files: 1, fields: 1, parts: 2 },
});

@Controller('admin/system-backup-restores')
export class SystemBackupRestoreController {
  constructor(private readonly restores: SystemBackupRestoreService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('system.backup.read')
  async list(@Query('limit') limit: string | undefined, @Query('offset') offset: string | undefined) {
    return this.restores.list(limit, offset);
  }

  @Post('uploads')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard, CsrfGuard, StepUpGuard)
  @RequirePermissions('system.backup.restore')
  @RequireStepUp(300)
  @UseInterceptors(restoreUpload)
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: SystemBackupReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    if (!file?.path) throw new BadRequestException({ code: 'SYSTEM_BACKUP_UPLOAD_REQUIRED' });
    return { data: await this.restores.upload(file.path, body.reason, key, user.userId, auditRequestContext(request)) };
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('system.backup.read')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.restores.get(id);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard, CsrfGuard, StepUpGuard)
  @RequirePermissions('system.backup.restore')
  @RequireStepUp(300)
  async confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SystemBackupRestoreConfirmDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.restores.confirm(id, body.reason, body.confirmationText, key, user.userId, auditRequestContext(request));
    response.cookie('__Host-nun-restore', result.recoveryToken, {
      httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 4 * 60 * 60 * 1000,
    });
    return { data: result.data };
  }

  @Get(':id/recovery-status')
  @Header('Cache-Control', 'private, no-store')
  async recoveryStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = request.cookies?.['__Host-nun-restore'];
    const result = await this.restores.recoveryStatus(id, token);
    if (token) response.cookie('__Host-nun-restore', token, {
      httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 4 * 60 * 60 * 1000,
    });
    return result;
  }

  @Post(':id/sign-off')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  async signOff(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SystemBackupRestoreSignoffDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertRecoveryOrigin(request);
    const result = await this.restores.signOff(id, request.cookies?.['__Host-nun-restore'], body as RestoreSignoffChecklist);
    response.clearCookie('__Host-nun-restore', { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
    return result;
  }

  @Post(':id/recovery-rollback')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  async rollback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SystemBackupRestoreRollbackDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertRecoveryOrigin(request);
    const result = await this.restores.rollbackWithCapability(id, request.cookies?.['__Host-nun-restore'], body.reason, body.confirmationText);
    response.clearCookie('__Host-nun-restore', { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
    return result;
  }

  private assertRecoveryOrigin(request: Request): void {
    const origin = request.headers.origin;
    const normalize = (value: string) => {
      try { return new URL(value).origin; } catch { return ''; }
    };
    const allowed = (process.env.CORS_ORIGINS ?? '').split(',').map(value => normalize(value.trim())).filter(Boolean);
    if (!origin || !allowed.includes(normalize(origin))) throw new ForbiddenException({ code: 'SYSTEM_BACKUP_RECOVERY_ORIGIN_INVALID' });
  }
}
