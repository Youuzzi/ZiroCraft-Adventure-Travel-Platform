import {
  BadRequestException,
  ForbiddenException,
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
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { chmod, lstat, mkdir, rm } from 'node:fs/promises';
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
import {
  SystemBackupRestoreService,
  type RestoreSignoffChecklist,
} from './system-backup-restore.service.js';
import {
  SystemBackupRestoreConfirmDto,
  SystemBackupRestoreRollbackDto,
  SystemBackupRestoreSignoffDto,
} from './system-backup-restore.dto.js';

const configuredLimit = Number(process.env.BACKUP_MAX_UPLOAD_BYTES ?? 10 * 1024 * 1024 * 1024);
const uploadLimit =
  Number.isSafeInteger(configuredLimit) && configuredLimit > 0
    ? Math.min(configuredLimit, 50 * 1024 * 1024 * 1024)
    : 10 * 1024 * 1024 * 1024;

type RestoreUploadFile = { stream: Readable };
type RestoreUploadInfo = { destination: string; filename: string; path: string; size: number };
type RestoreUploadCallback = (error: Error | null, info?: RestoreUploadInfo) => void;

async function ensureUploadDirectory(): Promise<string> {
  const root = process.env.BACKUP_STORAGE_ROOT?.trim();
  if (!root || !isAbsolute(root)) throw new Error('BACKUP_STORAGE_ROOT_REQUIRED');
  const rootPath = resolve(root);
  const applicationRoot = resolve(process.cwd());
  if (rootPath === applicationRoot || rootPath.startsWith(applicationRoot + sep)) {
    throw new Error('BACKUP_STORAGE_ROOT_MUST_BE_OUTSIDE_APPLICATION_RELEASE');
  }
  const controlDirectory = join(rootPath, '.system-backup');
  const directory = join(controlDirectory, 'uploads');
  for (const target of [rootPath, controlDirectory, directory]) {
    await mkdir(target, { recursive: true, mode: 0o700 });
    const info = await lstat(target);
    if (info.isSymbolicLink() || !info.isDirectory())
      throw new Error('SYSTEM_BACKUP_UPLOAD_STORAGE_INVALID');
    await chmod(target, 0o700);
  }
  return directory;
}

const restoreUploadStorage = {
  _handleFile: (_request: Request, file: RestoreUploadFile, callback: RestoreUploadCallback) => {
    void ensureUploadDirectory()
      .then((directory) => {
        const filename = randomUUID() + '.upload';
        const path = join(directory, filename);
        const output = createWriteStream(path, { flags: 'wx', mode: 0o600 });
        let size = 0;
        file.stream.on('data', (chunk: Buffer) => {
          size += chunk.length;
        });
        void pipeline(file.stream, output).then(
          () => callback(null, { destination: directory, filename, path, size }),
          (error) => {
            void rm(path, { force: true }).finally(() =>
              callback(error instanceof Error ? error : new Error('SYSTEM_BACKUP_UPLOAD_FAILED')),
            );
          },
        );
      })
      .catch((error) =>
        callback(
          error instanceof Error ? error : new Error('SYSTEM_BACKUP_UPLOAD_STORAGE_UNAVAILABLE'),
        ),
      );
  },
  _removeFile: (
    _request: Request,
    file: { path?: string },
    callback: (error?: Error | null) => void,
  ) => {
    if (!file.path) {
      callback(null);
      return;
    }
    void rm(file.path, { force: true }).then(
      () => callback(null),
      (error) =>
        callback(error instanceof Error ? error : new Error('SYSTEM_BACKUP_UPLOAD_REMOVE_FAILED')),
    );
  },
};

const restoreUpload = FileInterceptor('file', {
  storage: restoreUploadStorage as never,
  limits: { fileSize: uploadLimit, files: 1, fields: 1, parts: 2 },
});

@Controller('admin/system-backup-restores')
export class SystemBackupRestoreController {
  constructor(private readonly restores: SystemBackupRestoreService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(SessionAuthGuard, PermissionsGuard)
  @RequirePermissions('system.backup.read')
  async list(
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
  ) {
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
    @UploadedFile() file: { path: string } | undefined,
    @Body() body: SystemBackupReasonDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    if (!file?.path) throw new BadRequestException({ code: 'SYSTEM_BACKUP_UPLOAD_REQUIRED' });
    return {
      data: await this.restores.upload(
        file.path,
        body.reason,
        key,
        user.userId,
        auditRequestContext(request),
      ),
    };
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
    const result = await this.restores.confirm(
      id,
      body.reason,
      body.confirmationText,
      key,
      user.userId,
      auditRequestContext(request),
    );
    response.cookie('__Host-nun-restore', result.recoveryToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 4 * 60 * 60 * 1000,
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
    if (token)
      response.cookie('__Host-nun-restore', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/',
        maxAge: 4 * 60 * 60 * 1000,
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
    const result = await this.restores.signOff(
      id,
      request.cookies?.['__Host-nun-restore'],
      body as RestoreSignoffChecklist,
    );
    response.clearCookie('__Host-nun-restore', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
    });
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
    const result = await this.restores.rollbackWithCapability(
      id,
      request.cookies?.['__Host-nun-restore'],
      body.reason,
      body.confirmationText,
    );
    response.clearCookie('__Host-nun-restore', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
    });
    return result;
  }

  private assertRecoveryOrigin(request: Request): void {
    const origin = request.headers.origin;
    const normalize = (value: string) => {
      try {
        return new URL(value).origin;
      } catch {
        return '';
      }
    };
    const allowed = (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((value) => normalize(value.trim()))
      .filter(Boolean);
    if (!origin || !allowed.includes(normalize(origin)))
      throw new ForbiddenException({ code: 'SYSTEM_BACKUP_RECOVERY_ORIGIN_INVALID' });
  }
}
