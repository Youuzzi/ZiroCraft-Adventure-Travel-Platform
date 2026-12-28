import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, lstat, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, resolve, sep } from 'node:path';
import {
  createBackup,
  preflightRestore,
  recoverRestore,
  restoreBackup,
  verifyBackup,
  finalizeRestore,
} from '../../commands/backup-runtime.js';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import { RuntimeMaintenanceService } from './runtime-maintenance.service.js';
import { RuntimeWorkloadCoordinator } from './runtime-workload-coordinator.service.js';

type BackupStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'QUARANTINED';
interface BackupJob {
  id: string;
  kind: 'BACKUP';
  status: BackupStatus;
  actorUserId: string;
  requestId: string;
  reason: string;
  createdAt: string;
  updatedAt: string;
  backupId?: string | undefined;
  bundlePath?: string | undefined;
  bundleBytes?: number | undefined;
  bundleSha256?: string | undefined;
  failureCode?: string | undefined;
}
interface IdempotencyRecord {
  requestHash: string;
  jobId: string;
}
interface CommandResult {
  [key: string]: unknown;
}

function codeOf(error: unknown): string {
  if (error instanceof Error && /^[A-Z0-9_:-]{1,120}$/.test(error.message)) return error.message;
  return 'SYSTEM_BACKUP_OPERATION_FAILED';
}

@Injectable()
export class SystemBackupService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly maintenance: RuntimeMaintenanceService,
    private readonly workloads: RuntimeWorkloadCoordinator,
  ) {}

  private root(): string {
    const raw = process.env.BACKUP_STORAGE_ROOT?.trim();
    if (!raw || !isAbsolute(raw)) throw new Error('BACKUP_STORAGE_ROOT_REQUIRED');
    const root = resolve(raw);
    const applicationRoot = resolve(process.cwd());
    if (root === applicationRoot || root.startsWith(applicationRoot + sep))
      throw new Error('BACKUP_STORAGE_ROOT_MUST_BE_OUTSIDE_APPLICATION_RELEASE');
    return root;
  }

  private installation(): string {
    const value = process.env.BACKUP_INSTALLATION_ID?.trim();
    if (!value || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,79}$/.test(value))
      throw new Error('BACKUP_INSTALLATION_ID_INVALID');
    return value;
  }

  private jobsDirectory(): string {
    return join(this.root(), '.system-backup', 'jobs');
  }
  private idempotencyDirectory(): string {
    return join(this.root(), '.system-backup', 'idempotency');
  }
  private jobPath(id: string): string {
    return join(this.jobsDirectory(), id + '.json');
  }

  private async ensurePrivateDirectory(directory: string): Promise<void> {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const info = await lstat(directory);
    if (info.isSymbolicLink() || !info.isDirectory())
      throw new Error('SYSTEM_BACKUP_STORAGE_DIRECTORY_INVALID');
    await chmod(directory, 0o700);
  }

  private async ensureDirectories(): Promise<void> {
    await this.ensurePrivateDirectory(this.root());
    await this.ensurePrivateDirectory(join(this.root(), '.system-backup'));
    await this.ensurePrivateDirectory(this.jobsDirectory());
    await this.ensurePrivateDirectory(this.idempotencyDirectory());
  }

  private async writeJob(job: BackupJob): Promise<void> {
    await this.ensureDirectories();
    const target = this.jobPath(job.id);
    const temporary = target + '.' + randomUUID() + '.tmp';
    await writeFile(temporary, JSON.stringify(job), { flag: 'wx', mode: 0o600 });
    await chmod(temporary, 0o600);
    await rename(temporary, target);
  }

  private async readJob(id: string): Promise<BackupJob> {
    if (!/^[0-9a-f-]{36}$/.test(id))
      throw new NotFoundException({ code: 'SYSTEM_BACKUP_NOT_FOUND' });
    try {
      const info = await lstat(this.jobPath(id));
      if (info.isSymbolicLink() || !info.isFile()) throw new Error('SYSTEM_BACKUP_JOB_INVALID');
      const job = JSON.parse(await readFile(this.jobPath(id), 'utf8')) as BackupJob;
      if (job.id !== id || job.kind !== 'BACKUP') throw new Error('SYSTEM_BACKUP_JOB_INVALID');
      return job;
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        throw new NotFoundException({ code: 'SYSTEM_BACKUP_NOT_FOUND' });
      }
      throw error;
    }
  }

  private async hashFile(path: string): Promise<string> {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
    return hash.digest('hex');
  }

  private publicJob(job: BackupJob) {
    return {
      id: job.id,
      kind: job.kind,
      status: job.status,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      backupId: job.backupId ?? null,
      bundleBytes: job.bundleBytes ?? null,
      bundleSha256: job.bundleSha256 ?? null,
      failureCode: job.failureCode ?? null,
    };
  }

  async list(limitRaw?: string, offsetRaw?: string) {
    await this.ensureDirectories();
    const limit = Math.min(
      100,
      Math.max(1, Number.isSafeInteger(Number(limitRaw)) ? Number(limitRaw) : 25),
    );
    const offset = Math.max(0, Number.isSafeInteger(Number(offsetRaw)) ? Number(offsetRaw) : 0);
    const names = (await readdir(this.jobsDirectory())).filter((name) =>
      /^[0-9a-f-]{36}\.json$/.test(name),
    );
    const jobs = await Promise.all(
      names.map(async (name) => {
        const id = name.slice(0, -5);
        return this.readJob(id);
      }),
    );
    jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      items: jobs.slice(offset, offset + limit).map((job) => this.publicJob(job)),
      meta: { limit, offset, total: jobs.length },
    };
  }

  async get(id: string) {
    return { data: this.publicJob(await this.readJob(id)) };
  }

  async create(
    reasonRaw: string,
    key: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    const reason = reasonRaw.trim();
    if (reason.length < 8 || reason.length > 240)
      throw new ConflictException({ code: 'SYSTEM_BACKUP_REASON_INVALID' });
    if (!key || key.length < 16 || key.length > 128)
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    await this.ensureDirectories();
    const requestHash = createHash('sha256').update(JSON.stringify({ reason })).digest('hex');
    const keyHash = createHash('sha256')
      .update(actorUserId + ':' + key)
      .digest('hex');
    const idempotencyPath = join(this.idempotencyDirectory(), keyHash + '.json');
    let jobId: string;
    try {
      jobId = randomUUID();
      const record: IdempotencyRecord = { requestHash, jobId };
      await writeFile(idempotencyPath, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST'))
        throw error;
      const record = JSON.parse(await readFile(idempotencyPath, 'utf8')) as IdempotencyRecord;
      if (record.requestHash !== requestHash)
        throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
      jobId = record.jobId;
      try {
        return this.publicJob(await this.readJob(jobId));
      } catch (cause) {
        if (!(cause instanceof NotFoundException)) throw cause;
      }
    }

    const now = new Date().toISOString();
    const job: BackupJob = {
      id: jobId,
      kind: 'BACKUP',
      status: 'QUEUED',
      actorUserId,
      requestId: context.requestId,
      reason,
      createdAt: now,
      updatedAt: now,
    };
    await this.writeJob(job);
    try {
      await this.recordAudit(job, 'SYSTEM_BACKUP_REQUESTED', 'SUCCESS');
    } catch {
      await this.writeJob({
        ...job,
        status: 'FAILED',
        failureCode: 'AUDIT_WRITE_FAILED',
        updatedAt: new Date().toISOString(),
      });
      throw new Error('SYSTEM_BACKUP_AUDIT_FAILED');
    }
    void this.runCreate(job).catch(() => undefined);
    return this.publicJob(job);
  }

  private async recordAudit(
    job: BackupJob,
    action: string,
    outcome: 'SUCCESS' | 'FAILED',
  ): Promise<void> {
    await this.prisma.$transaction((tx) =>
      this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: job.actorUserId,
        action,
        entityType: 'SYSTEM_BACKUP',
        entityId: job.id,
        outcome,
        requestId: job.requestId,
        reason: job.reason,
        metadata: {
          backupId: job.backupId ?? null,
          status: job.status,
          failureCode: job.failureCode ?? null,
        },
      }),
    );
  }

  private async runCli(args: string[], extraEnv: NodeJS.ProcessEnv = {}): Promise<CommandResult> {
    const [command, ...parameters] = args;
    const previousMaintenance = process.env.BACKUP_MAINTENANCE_CONFIRMED;
    for (const [key, value] of Object.entries(extraEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    try {
      if (command === 'create' && parameters.length === 0) return await createBackup();
      if (command === 'verify' && parameters.length === 1)
        return await verifyBackup(parameters[0]!);
      if (command === 'preflight' && parameters.length === 1)
        return await preflightRestore(parameters[0]!);
      if (command === 'restore' && parameters.length === 2)
        return await restoreBackup(parameters[0]!, parameters[1]!);
      if (command === 'recover' && parameters.length === 1)
        return await recoverRestore(parameters[0]!);
      if (command === 'finalize' && parameters.length === 1)
        return await finalizeRestore(parameters[0]!);
      throw new Error('BACKUP_RUNTIME_ARGUMENT_INVALID');
    } finally {
      if (previousMaintenance === undefined) delete process.env.BACKUP_MAINTENANCE_CONFIRMED;
      else process.env.BACKUP_MAINTENANCE_CONFIRMED = previousMaintenance;
    }
  }

  private async runCreate(job: BackupJob): Promise<void> {
    let maintenanceEntered = false;
    let workersPaused = false;
    let quarantine = false;
    let current: BackupJob = { ...job, status: 'RUNNING', updatedAt: new Date().toISOString() };
    await this.writeJob(current);
    try {
      await this.maintenance.enter(job.id, 'BACKUP');
      maintenanceEntered = true;
      workersPaused = true;
      await this.workloads.pauseWorkers();
      const created = await this.runCli(['create'], { BACKUP_MAINTENANCE_CONFIRMED: 'true' });
      const bundlePath = typeof created.bundlePath === 'string' ? resolve(created.bundlePath) : '';
      const expectedRoot = resolve(this.root(), this.installation()) + sep;
      if (!bundlePath.startsWith(expectedRoot) || !bundlePath.endsWith('.zcbak'))
        throw new Error('BACKUP_BUNDLE_PATH_INVALID');
      const verified = await this.runCli(['verify', bundlePath]);
      if (verified.status !== 'ARTIFACT_VERIFIED' || verified.restoreCompatible !== true) {
        throw new Error('SYSTEM_BACKUP_NOT_RESTORE_COMPATIBLE');
      }
      const info = await lstat(bundlePath);
      if (info.isSymbolicLink() || !info.isFile()) throw new Error('BACKUP_BUNDLE_FILE_INVALID');
      current = {
        ...current,
        status: 'SUCCEEDED',
        backupId: String(created.backupId),
        bundlePath,
        bundleBytes: info.size,
        bundleSha256: String(created.bundleSha256),
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(current);
      await this.recordAudit(current, 'SYSTEM_BACKUP_CREATED', 'SUCCESS');
      await this.maintenance.updatePhase('RESUMING');
      await this.workloads.resumeWorkers();
      workersPaused = false;
      try {
        await this.maintenance.leave();
        maintenanceEntered = false;
      } catch {
        quarantine = true;
        await this.workloads.pauseWorkers();
        workersPaused = true;
        await this.maintenance.updatePhase('QUARANTINED');
        throw new Error('SYSTEM_BACKUP_QUARANTINED');
      }
    } catch (error) {
      current = {
        ...current,
        status: 'FAILED',
        failureCode: codeOf(error),
        updatedAt: new Date().toISOString(),
      };
      try {
        await this.writeJob(current);
      } catch {
        quarantine = true;
      }
      try {
        await this.recordAudit(current, 'SYSTEM_BACKUP_FAILED', 'FAILED');
      } catch {
        quarantine = true;
      }
      if (workersPaused && !quarantine) {
        try {
          await this.maintenance.updatePhase('RESUMING');
          await this.workloads.resumeWorkers();
          workersPaused = false;
        } catch {
          quarantine = true;
        }
      }
      if (maintenanceEntered && !quarantine) {
        try {
          await this.maintenance.leave();
          maintenanceEntered = false;
        } catch {
          quarantine = true;
        }
      }
      if (quarantine && maintenanceEntered) {
        try {
          await this.maintenance.updatePhase('QUARANTINED');
        } catch {
          /* Existing marker still blocks traffic. */
        }
      }
      if (quarantine) {
        current = {
          ...current,
          status: 'QUARANTINED',
          failureCode: 'SYSTEM_BACKUP_RECOVERY_REQUIRED',
          updatedAt: new Date().toISOString(),
        };
        try {
          await this.writeJob(current);
        } catch {
          /* Durable maintenance marker remains the safety control. */
        }
      }
    }
  }

  async recover(id: string, reasonRaw: string, actorUserId: string, context: AuditRequestContext) {
    const job = await this.readJob(id);
    const reason = reasonRaw.trim();
    if (reason.length < 8 || reason.length > 240)
      throw new ConflictException({ code: 'SYSTEM_BACKUP_REASON_INVALID' });
    if (
      !this.maintenance.isActive ||
      this.maintenance.currentMarker?.mode !== 'BACKUP' ||
      this.maintenance.currentMarker?.jobId !== id ||
      job.status !== 'QUARANTINED'
    ) {
      throw new ConflictException({ code: 'SYSTEM_BACKUP_NOT_RECOVERABLE' });
    }
    let verified = false;
    if (job.bundlePath && job.bundleSha256) {
      try {
        const path = resolve(job.bundlePath);
        const expectedRoot = resolve(this.root(), this.installation()) + sep;
        const info = await lstat(path);
        if (
          path.startsWith(expectedRoot) &&
          info.isFile() &&
          !info.isSymbolicLink() &&
          info.size === job.bundleBytes &&
          (await this.hashFile(path)) === job.bundleSha256
        ) {
          const result = await verifyBackup(path);
          verified = result.status === 'ARTIFACT_VERIFIED' && result.restoreCompatible === true;
        }
      } catch {
        verified = false;
      }
    }
    try {
      await this.workloads.pauseWorkers();
      await this.prisma.$transaction((tx) =>
        this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId,
          action: 'SYSTEM_BACKUP_MAINTENANCE_RECOVERED',
          entityType: 'SYSTEM_BACKUP',
          entityId: job.id,
          outcome: 'SUCCESS',
          requestId: context.requestId,
          sourceIp: context.sourceIp,
          userAgent: context.userAgent,
          reason,
          metadata: { previousFailureCode: job.failureCode ?? null, backupVerified: verified },
        }),
      );
      await this.maintenance.updatePhase('RESUMING');
      await this.workloads.resumeWorkers();
      const recovered: BackupJob = {
        ...job,
        status: verified ? 'SUCCEEDED' : 'FAILED',
        reason,
        failureCode: verified
          ? undefined
          : (job.failureCode ?? 'SYSTEM_BACKUP_RECOVERY_INCOMPLETE'),
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(recovered);
      await this.maintenance.leave();
      return { data: this.publicJob(recovered) };
    } catch {
      try {
        await this.workloads.pauseWorkers();
      } catch {
        /* Keep quarantine closed. */
      }
      const quarantined: BackupJob = {
        ...job,
        status: 'QUARANTINED',
        failureCode: 'SYSTEM_BACKUP_RECOVERY_REQUIRED',
        reason,
        updatedAt: new Date().toISOString(),
      };
      try {
        await this.writeJob(quarantined);
      } catch {
        /* Persistent marker remains. */
      }
      try {
        await this.maintenance.updatePhase('QUARANTINED');
      } catch {
        /* Persistent marker remains. */
      }
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RECOVERY_REQUIRED' });
    }
  }

  async onModuleInit(): Promise<void> {
    const marker = this.maintenance.currentMarker;
    if (!marker || !this.maintenance.isActive || marker.mode !== 'BACKUP') return;
    try {
      const job = await this.readJob(marker.jobId);
      if (job.status === 'RUNNING' || job.status === 'QUEUED' || job.status === 'SUCCEEDED') {
        await this.workloads.pauseWorkers();
        await this.writeJob({
          ...job,
          status: 'QUARANTINED',
          failureCode: 'SYSTEM_BACKUP_INTERRUPTED',
          updatedAt: new Date().toISOString(),
        });
      }
      await this.maintenance.updatePhase('QUARANTINED');
    } catch {
      await this.maintenance.updatePhase('QUARANTINED').catch(() => undefined);
    }
  }

  async download(id: string, reasonRaw: string, actorUserId: string, context: AuditRequestContext) {
    const reason = reasonRaw.trim();
    if (reason.length < 8 || reason.length > 240)
      throw new ConflictException({ code: 'SYSTEM_BACKUP_REASON_INVALID' });
    const job = await this.readJob(id);
    if (job.status !== 'SUCCEEDED' || !job.bundlePath || !job.bundleSha256)
      throw new ConflictException({ code: 'SYSTEM_BACKUP_NOT_VERIFIED' });
    if (job.actorUserId !== actorUserId)
      throw new NotFoundException({ code: 'SYSTEM_BACKUP_NOT_FOUND' });
    const path = resolve(job.bundlePath);
    const expectedRoot = resolve(this.root(), this.installation()) + sep;
    if (!path.startsWith(expectedRoot) || basename(path) !== job.backupId + '.zcbak')
      throw new Error('BACKUP_BUNDLE_PATH_INVALID');
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile() || info.size !== job.bundleBytes)
      throw new Error('BACKUP_BUNDLE_FILE_INVALID');
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
    if (hash.digest('hex') !== job.bundleSha256)
      throw new ConflictException({ code: 'SYSTEM_BACKUP_NOT_VERIFIED' });
    await this.prisma.$transaction((tx) =>
      this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId,
        action: 'SYSTEM_BACKUP_DOWNLOADED',
        entityType: 'SYSTEM_BACKUP',
        entityId: job.id,
        outcome: 'SUCCESS',
        requestId: context.requestId,
        sourceIp: context.sourceIp,
        userAgent: context.userAgent,
        reason,
        metadata: { backupId: job.backupId, bundleBytes: job.bundleBytes },
      }),
    );
    return { path, size: info.size, filename: job.backupId + '.zcbak' };
  }
}
