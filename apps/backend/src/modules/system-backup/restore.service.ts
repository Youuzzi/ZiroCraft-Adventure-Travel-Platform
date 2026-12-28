import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, lstat, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve, sep } from 'node:path';
import {
  finalizeRestore,
  preflightRestore,
  recoverRestore,
  restoreBackup,
  verifyBackup,
} from '../../commands/backup-runtime.js';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { AuditRequestContext } from '../../common/request-context.js';
import { RuntimeMaintenanceService } from './runtime-maintenance.service.js';
import { RuntimeWorkloadCoordinator } from './runtime-workload-coordinator.service.js';

export type RestoreStatus =
  | 'VERIFYING'
  | 'VERIFIED'
  | 'REJECTED'
  | 'QUEUED'
  | 'RUNNING'
  | 'AWAITING_OWNER_SIGNOFF'
  | 'RELEASED'
  | 'FAILED'
  | 'QUARANTINED'
  | 'ROLLED_BACK';

export interface RestoreSignoffChecklist {
  ownerIdentity: boolean;
  rbacAndMfa: boolean;
  sessionsAndAccessGrants: boolean;
  auditAndOutbox: boolean;
  mediaIntegrity: boolean;
  legalHoldAndRetention: boolean;
  externalProviderReconciliation: boolean;
  configurationAndSecrets: boolean;
}

interface RestoreJob {
  id: string;
  kind: 'RESTORE';
  status: RestoreStatus;
  actorUserId: string;
  requestId: string;
  reason: string;
  createdAt: string;
  updatedAt: string;
  uploadPath: string;
  uploadSha256: string;
  bundleBytes: number;
  backupId?: string | undefined;
  applicationVersion?: string | null | undefined;
  schemaVersion?: string | null | undefined;
  restoreCompatible: boolean;
  restoreAvailable: boolean;
  restoreUnavailableReason?: string | undefined;
  failureCode?: string | undefined;
  recoveryTokenHash?: string | undefined;
  recoveryTokenExpiresAt?: string | undefined;
  confirmIdempotencyKeyHash?: string | undefined;
  confirmRequestHash?: string | undefined;
  safetyBackupPath?: string | undefined;
  previousDatabase?: string | undefined;
  previousMedia?: string | undefined;
  quarantinedOutboxCount?: number | undefined;
  sourceIp?: string | undefined;
  userAgent?: string | undefined;
  checklist?: RestoreSignoffChecklist | undefined;
  signedOffAt?: string | undefined;
}
interface IdempotencyRecord {
  requestHash: string;
  jobId: string;
}

function safeCode(error: unknown): string {
  if (error instanceof Error && /^[A-Z0-9_:-]{1,120}$/.test(error.message)) return error.message;
  return 'SYSTEM_BACKUP_RESTORE_FAILED';
}

@Injectable()
export class SystemBackupRestoreService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly maintenance: RuntimeMaintenanceService,
    private readonly workloads: RuntimeWorkloadCoordinator,
  ) {}

  private root(): string {
    const value = process.env.BACKUP_STORAGE_ROOT?.trim();
    if (!value || !isAbsolute(value)) throw new Error('BACKUP_STORAGE_ROOT_REQUIRED');
    const root = resolve(value);
    const applicationRoot = resolve(process.cwd());
    if (root === applicationRoot || root.startsWith(applicationRoot + sep))
      throw new Error('BACKUP_STORAGE_ROOT_MUST_BE_OUTSIDE_APPLICATION_RELEASE');
    return root;
  }

  private jobsDirectory(): string {
    return join(this.root(), '.system-backup', 'restores');
  }
  private uploadsDirectory(): string {
    return join(this.root(), '.system-backup', 'uploads');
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
    await this.ensurePrivateDirectory(this.uploadsDirectory());
    await this.ensurePrivateDirectory(this.idempotencyDirectory());
  }

  private async writeJob(job: RestoreJob): Promise<void> {
    await this.ensureDirectories();
    const target = this.jobPath(job.id);
    const temporary = target + '.' + randomUUID() + '.tmp';
    await writeFile(temporary, JSON.stringify(job), { flag: 'wx', mode: 0o600 });
    await chmod(temporary, 0o600);
    await rename(temporary, target);
  }

  private async readJob(id: string): Promise<RestoreJob> {
    if (!/^[0-9a-f-]{36}$/.test(id))
      throw new NotFoundException({ code: 'SYSTEM_BACKUP_RESTORE_NOT_FOUND' });
    try {
      const info = await lstat(this.jobPath(id));
      if (info.isSymbolicLink() || !info.isFile())
        throw new Error('SYSTEM_BACKUP_RESTORE_JOB_INVALID');
      const job = JSON.parse(await readFile(this.jobPath(id), 'utf8')) as RestoreJob;
      if (job.id !== id || job.kind !== 'RESTORE')
        throw new Error('SYSTEM_BACKUP_RESTORE_JOB_INVALID');
      return job;
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        throw new NotFoundException({ code: 'SYSTEM_BACKUP_RESTORE_NOT_FOUND' });
      }
      throw error;
    }
  }

  private publicJob(job: RestoreJob) {
    return {
      id: job.id,
      kind: job.kind,
      status: job.status,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      backupId: job.backupId ?? null,
      bundleBytes: job.bundleBytes,
      applicationVersion: job.applicationVersion ?? null,
      schemaVersion: job.schemaVersion ?? null,
      restoreCompatible: job.restoreCompatible,
      restoreAvailable: job.restoreAvailable,
      restoreUnavailableReason: job.restoreUnavailableReason ?? null,
      failureCode: job.failureCode ?? null,
      quarantinedOutboxCount: job.quarantinedOutboxCount ?? null,
      checklist: job.checklist ?? null,
      signedOffAt: job.signedOffAt ?? null,
    };
  }

  private async hashFile(path: string): Promise<string> {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
    return hash.digest('hex');
  }

  private async recordAudit(
    job: RestoreJob,
    action: string,
    outcome: 'SUCCESS' | 'FAILED',
  ): Promise<void> {
    await this.prisma.$transaction((tx) =>
      this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: job.actorUserId,
        action,
        entityType: 'SYSTEM_BACKUP_RESTORE',
        entityId: job.id,
        outcome,
        requestId: job.requestId,
        sourceIp: job.sourceIp,
        userAgent: job.userAgent,
        reason: job.reason,
        metadata: {
          backupId: job.backupId ?? null,
          status: job.status,
          failureCode: job.failureCode ?? null,
          quarantinedOutboxCount: job.quarantinedOutboxCount ?? null,
        },
      }),
    );
  }

  private async runRuntime<T extends Record<string, unknown>>(
    operation: () => Promise<T>,
    maintenanceConfirmed = false,
  ): Promise<T> {
    const previous = process.env.BACKUP_MAINTENANCE_CONFIRMED;
    if (maintenanceConfirmed) process.env.BACKUP_MAINTENANCE_CONFIRMED = 'true';
    try {
      return await operation();
    } finally {
      if (previous === undefined) delete process.env.BACKUP_MAINTENANCE_CONFIRMED;
      else process.env.BACKUP_MAINTENANCE_CONFIRMED = previous;
    }
  }

  private async readJournal(
    expectedJobId?: string,
  ): Promise<{ jobId: string; phase: string; quarantinedOutboxCount?: number | undefined } | null> {
    const path = join(this.root(), '.system-backup', 'restore-journal.json');
    try {
      const info = await lstat(path);
      if (info.isSymbolicLink() || !info.isFile())
        throw new Error('SYSTEM_BACKUP_RESTORE_JOURNAL_INVALID');
      const journal = JSON.parse(await readFile(path, 'utf8')) as {
        jobId?: unknown;
        phase?: unknown;
        quarantinedOutboxCount?: unknown;
      };
      if (typeof journal.jobId !== 'string' || typeof journal.phase !== 'string')
        throw new Error('SYSTEM_BACKUP_RESTORE_JOURNAL_INVALID');
      if (expectedJobId && journal.jobId !== expectedJobId) return null;
      return {
        jobId: journal.jobId,
        phase: journal.phase,
        quarantinedOutboxCount:
          typeof journal.quarantinedOutboxCount === 'number'
            ? journal.quarantinedOutboxCount
            : undefined,
      };
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
        return null;
      throw error;
    }
  }

  private deriveRecoveryToken(jobId: string, keyHash: string, requestHash: string): string {
    const encoded = process.env.BACKUP_ENCRYPTION_KEY ?? '';
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32) throw new Error('BACKUP_ENCRYPTION_KEY_INVALID');
    return createHmac('sha256', key)
      .update('NUN_RESTORE_RECOVERY:' + jobId + ':' + keyHash + ':' + requestHash)
      .digest('base64url');
  }

  private verifyToken(job: RestoreJob, token: string | undefined): void {
    if (
      !token ||
      !job.recoveryTokenHash ||
      !job.recoveryTokenExpiresAt ||
      Date.parse(job.recoveryTokenExpiresAt) <= Date.now()
    ) {
      throw new ForbiddenException({ code: 'SYSTEM_BACKUP_RECOVERY_CAPABILITY_INVALID' });
    }
    const expected = Buffer.from(job.recoveryTokenHash, 'hex');
    const actual = Buffer.from(createHash('sha256').update(token).digest('hex'), 'hex');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new ForbiddenException({ code: 'SYSTEM_BACKUP_RECOVERY_CAPABILITY_INVALID' });
    }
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
    const jobs = await Promise.all(names.map((name) => this.readJob(name.slice(0, -5))));
    jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      items: jobs.slice(offset, offset + limit).map((job) => this.publicJob(job)),
      meta: { limit, offset, total: jobs.length },
    };
  }

  async get(id: string) {
    return { data: this.publicJob(await this.readJob(id)) };
  }

  async upload(
    uploadPath: string,
    reasonRaw: string,
    key: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    const reason = reasonRaw.trim();
    if (reason.length < 8 || reason.length > 240)
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_REASON_INVALID' });
    if (!key || key.length < 16 || key.length > 128)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    await this.ensureDirectories();
    const path = resolve(uploadPath);
    const expectedDirectory = resolve(this.uploadsDirectory()) + sep;
    if (!path.startsWith(expectedDirectory))
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_UPLOAD_PATH_INVALID' });
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile() || info.size <= 0)
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_UPLOAD_INVALID' });
    await chmod(path, 0o600);
    const uploadSha256 = await this.hashFile(path);
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ reason, uploadSha256 }))
      .digest('hex');
    const keyHash = createHash('sha256')
      .update(actorUserId + ':restore:' + key)
      .digest('hex');
    const idempotencyPath = join(this.idempotencyDirectory(), 'restore-' + keyHash + '.json');
    let jobId: string;
    try {
      jobId = randomUUID();
      await writeFile(idempotencyPath, JSON.stringify({ requestHash, jobId }), {
        flag: 'wx',
        mode: 0o600,
      });
    } catch (error) {
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST'))
        throw error;
      const record = JSON.parse(await readFile(idempotencyPath, 'utf8')) as IdempotencyRecord;
      if (!/^[0-9a-f-]{36}$/.test(record.jobId)) {
        await rm(path, { force: true });
        throw new Error('SYSTEM_BACKUP_IDEMPOTENCY_RECORD_INVALID');
      }
      if (record.requestHash !== requestHash) {
        await rm(path, { force: true });
        throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
      }
      jobId = record.jobId;
      try {
        const existing = await this.readJob(jobId);
        await rm(path, { force: true });
        return this.publicJob(existing);
      } catch (readError) {
        if (!(readError instanceof NotFoundException)) throw readError;
        // Recover the same idempotent request if the process stopped after reserving the key but before persisting its job.
      }
    }
    const now = new Date().toISOString();
    const job: RestoreJob = {
      id: jobId,
      kind: 'RESTORE',
      status: 'VERIFYING',
      actorUserId,
      requestId: context.requestId,
      reason,
      createdAt: now,
      updatedAt: now,
      uploadPath: path,
      uploadSha256,
      bundleBytes: info.size,
      restoreCompatible: false,
      restoreAvailable: false,
      sourceIp: context.sourceIp,
      userAgent: context.userAgent,
    };
    await this.writeJob(job);
    try {
      const verified = await verifyBackup(path);
      job.backupId = verified.backupId;
      job.applicationVersion = verified.applicationVersion;
      job.schemaVersion = verified.schemaVersion;
      job.restoreCompatible = verified.restoreCompatible;
      if (!job.restoreCompatible) {
        job.status = 'REJECTED';
        job.failureCode = 'SYSTEM_BACKUP_NOT_RESTORE_COMPATIBLE';
        await rm(path, { force: true });
      } else if (
        process.env.BACKUP_RESTORE_ENABLED === 'true' &&
        process.env.BACKUP_RESTORE_TOPOLOGY_CONFIRMED === 'true'
      ) {
        try {
          const preflight = await preflightRestore(path);
          job.restoreAvailable = preflight.status === 'RESTORE_PREFLIGHT_READY';
          if (!job.restoreAvailable)
            job.restoreUnavailableReason = 'SYSTEM_BACKUP_RESTORE_PREFLIGHT_FAILED';
        } catch (error) {
          job.restoreUnavailableReason = safeCode(error);
        }
        job.status = 'VERIFIED';
      } else {
        job.status = 'VERIFIED';
        job.restoreUnavailableReason = 'SYSTEM_BACKUP_RESTORE_UNAVAILABLE';
      }
      job.updatedAt = new Date().toISOString();
      await this.writeJob(job);
      await this.recordAudit(
        job,
        job.status === 'VERIFIED'
          ? 'SYSTEM_BACKUP_RESTORE_UPLOAD_VERIFIED'
          : 'SYSTEM_BACKUP_RESTORE_UPLOAD_REJECTED',
        job.status === 'VERIFIED' ? 'SUCCESS' : 'FAILED',
      );
      return this.publicJob(job);
    } catch (error) {
      job.status = 'REJECTED';
      job.failureCode = safeCode(error);
      job.updatedAt = new Date().toISOString();
      await this.writeJob(job);
      await rm(path, { force: true });
      try {
        await this.recordAudit(job, 'SYSTEM_BACKUP_RESTORE_UPLOAD_REJECTED', 'FAILED');
      } catch {
        /* Keep the local rejection record. */
      }
      return this.publicJob(job);
    }
  }

  async confirm(
    id: string,
    reasonRaw: string,
    confirmationText: string,
    key: string | undefined,
    actorUserId: string,
    context: AuditRequestContext,
  ) {
    const reason = reasonRaw.trim();
    if (reason.length < 8 || reason.length > 240)
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_REASON_INVALID' });
    if (!key || key.length < 16 || key.length > 128)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    let job = await this.readJob(id);
    if (!job.backupId || confirmationText !== 'RESTORE ' + job.backupId)
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_CONFIRMATION_MISMATCH' });
    if (
      job.status === 'FAILED' &&
      job.failureCode === 'SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP'
    ) {
      job = {
        ...job,
        status: 'VERIFIED',
        failureCode: undefined,
        recoveryTokenHash: undefined,
        recoveryTokenExpiresAt: undefined,
        confirmIdempotencyKeyHash: undefined,
        confirmRequestHash: undefined,
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(job);
    }
    const keyHash = createHash('sha256')
      .update(actorUserId + ':restore-confirm:' + key)
      .digest('hex');
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ reason, confirmationText, actorUserId }))
      .digest('hex');
    if (job.confirmIdempotencyKeyHash || job.confirmRequestHash) {
      if (
        job.confirmIdempotencyKeyHash !== keyHash ||
        job.confirmRequestHash !== requestHash ||
        job.status === 'RELEASED' ||
        job.status === 'ROLLED_BACK' ||
        job.status === 'FAILED'
      ) {
        throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
      }
      const recoveryToken = this.deriveRecoveryToken(job.id, keyHash, requestHash);
      const refreshed = {
        ...job,
        recoveryTokenExpiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(refreshed);
      return { data: this.publicJob(refreshed), recoveryToken };
    }
    if (
      job.status !== 'VERIFIED' ||
      !job.restoreCompatible ||
      !job.restoreAvailable ||
      !job.uploadPath
    ) {
      throw new ConflictException({
        code: job.restoreUnavailableReason ?? 'SYSTEM_BACKUP_RESTORE_NOT_AVAILABLE',
      });
    }
    if (this.maintenance.isActive)
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_IN_PROGRESS' });
    try {
      const preflight = await preflightRestore(job.uploadPath);
      if (preflight.status !== 'RESTORE_PREFLIGHT_READY')
        throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_PREFLIGHT_FAILED' });
    } catch (error) {
      throw new ConflictException({ code: safeCode(error) });
    }
    const recoveryToken = this.deriveRecoveryToken(job.id, keyHash, requestHash);
    const updated: RestoreJob = {
      ...job,
      status: 'QUEUED',
      actorUserId,
      requestId: context.requestId,
      reason,
      sourceIp: context.sourceIp,
      userAgent: context.userAgent,
      recoveryTokenHash: createHash('sha256').update(recoveryToken).digest('hex'),
      recoveryTokenExpiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
      confirmIdempotencyKeyHash: keyHash,
      confirmRequestHash: requestHash,
      updatedAt: new Date().toISOString(),
    };
    await this.writeJob(updated);
    try {
      await this.recordAudit(updated, 'SYSTEM_BACKUP_RESTORE_REQUESTED', 'SUCCESS');
    } catch {
      const failed: RestoreJob = {
        ...updated,
        status: 'FAILED',
        failureCode: 'SYSTEM_BACKUP_AUDIT_UNAVAILABLE',
        recoveryTokenHash: undefined,
        recoveryTokenExpiresAt: undefined,
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(failed);
      throw new ConflictException({ code: 'SYSTEM_BACKUP_AUDIT_UNAVAILABLE' });
    }
    void this.runRestore(updated).catch(() => undefined);
    return { data: this.publicJob(updated), recoveryToken };
  }

  private async runRestore(job: RestoreJob): Promise<void> {
    let entered = false;
    let workersPaused = false;
    let databaseDisconnected = false;
    let quarantine = false;
    let current: RestoreJob = { ...job, status: 'RUNNING', updatedAt: new Date().toISOString() };
    try {
      await this.writeJob(current);
      await this.maintenance.enter(job.id, 'RESTORE');
      entered = true;
      workersPaused = true;
      await this.workloads.pauseWorkers();
      databaseDisconnected = true;
      await this.workloads.disconnectDatabase();
      const result = await this.runRuntime(() => restoreBackup(job.uploadPath, job.id), true);
      if (result.status !== 'RESTORED_AWAITING_OWNER_SIGNOFF')
        throw new Error('SYSTEM_BACKUP_RESTORE_RESULT_INVALID');
      await this.workloads.reconnectDatabase();
      databaseDisconnected = false;
      current = {
        ...current,
        status: 'AWAITING_OWNER_SIGNOFF',
        safetyBackupPath: result.safetyBackupPath,
        previousDatabase: result.previousDatabase,
        previousMedia: result.previousMedia,
        quarantinedOutboxCount: result.quarantinedOutboxCount,
        updatedAt: new Date().toISOString(),
      };
      await this.recordAudit(current, 'SYSTEM_BACKUP_RESTORED_AWAITING_SIGNOFF', 'SUCCESS');
      await this.writeJob(current);
      await this.maintenance.updatePhase('AWAITING_OWNER_SIGNOFF');
      return;
    } catch (error) {
      const journal = await this.readJournal(job.id).catch(() => null);
      if (journal?.jobId === job.id && journal.phase === 'SWAP_COMPLETE') {
        try {
          if (databaseDisconnected) await this.workloads.reconnectDatabase();
          databaseDisconnected = false;
          current = {
            ...current,
            status: 'AWAITING_OWNER_SIGNOFF',
            quarantinedOutboxCount: journal.quarantinedOutboxCount ?? 0,
            updatedAt: new Date().toISOString(),
          };
          await this.recordAudit(current, 'SYSTEM_BACKUP_RESTORED_AWAITING_SIGNOFF', 'SUCCESS');
          await this.writeJob(current);
          await this.maintenance.updatePhase('AWAITING_OWNER_SIGNOFF');
          return;
        } catch {
          quarantine = true;
        }
      } else {
        let rolledBack = !journal || journal.phase === 'ROLLED_BACK';
        if (journal && journal.phase !== 'ROLLED_BACK' && journal.phase !== 'RELEASED') {
          try {
            await this.runRuntime(() => recoverRestore(job.id), true);
            rolledBack = true;
          } catch {
            rolledBack = false;
          }
        }
        if (rolledBack) {
          try {
            if (databaseDisconnected) await this.workloads.reconnectDatabase();
            databaseDisconnected = false;
            current = {
              ...current,
              status: journal ? 'ROLLED_BACK' : 'FAILED',
              failureCode: journal
                ? safeCode(error)
                : 'SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP',
              updatedAt: new Date().toISOString(),
            };
            await this.recordAudit(current, 'SYSTEM_BACKUP_RESTORE_FAILED', 'FAILED');
            await this.writeJob(current);
          } catch {
            quarantine = true;
          }
        } else quarantine = true;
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
      if (entered && !quarantine) {
        try {
          await this.maintenance.leave();
          entered = false;
        } catch {
          quarantine = true;
        }
      }
      if (quarantine && entered) {
        current = {
          ...current,
          status: 'QUARANTINED',
          failureCode: 'SYSTEM_BACKUP_RESTORE_QUARANTINED',
          updatedAt: new Date().toISOString(),
        };
        try {
          await this.writeJob(current);
        } catch {
          /* Persistent marker remains the guard. */
        }
        try {
          await this.maintenance.updatePhase('QUARANTINED');
        } catch {
          /* Persistent marker remains active. */
        }
      }
    }
  }

  async recoveryStatus(id: string, token: string | undefined) {
    const job = await this.readJob(id);
    this.verifyToken(job, token);
    const refreshed = {
      ...job,
      recoveryTokenExpiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await this.writeJob(refreshed);
    return {
      data: this.publicJob(refreshed),
      maintenancePhase: this.maintenance.currentMarker?.phase ?? null,
    };
  }

  private async assertRestoredOwner(userId: string): Promise<void> {
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{ status: string; is_owner: boolean; has_mfa: boolean }>
    >(
      'SELECT u.status, ' +
        "EXISTS (SELECT 1 FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = 'OWNER' AND r.is_system = true) AS is_owner, " +
        'EXISTS (SELECT 1 FROM mfa_credentials m WHERE m.user_id = u.id AND m.verified_at IS NOT NULL AND m.revoked_at IS NULL) AS has_mfa ' +
        'FROM users u WHERE u.id = $1::uuid',
      userId,
    );
    const owner = rows[0];
    if (!owner || owner.status !== 'ACTIVE' || !owner.is_owner || !owner.has_mfa) {
      throw new ForbiddenException({ code: 'SYSTEM_BACKUP_RESTORED_OWNER_REAUTH_REQUIRED' });
    }
  }

  async signOff(id: string, token: string | undefined, checklist: RestoreSignoffChecklist) {
    const job = await this.readJob(id);
    this.verifyToken(job, token);
    if (
      job.status !== 'AWAITING_OWNER_SIGNOFF' ||
      !this.maintenance.isActive ||
      this.maintenance.currentMarker?.jobId !== id ||
      this.maintenance.currentMarker?.mode !== 'RESTORE'
    ) {
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_NOT_AWAITING_SIGNOFF' });
    }
    if (
      Object.values(checklist).length !== 8 ||
      Object.values(checklist).some((value) => value !== true)
    ) {
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_RESTORE_CHECKLIST_INCOMPLETE' });
    }
    await this.assertRestoredOwner(job.actorUserId);
    await this.recordAudit(
      { ...job, checklist },
      'SYSTEM_BACKUP_RESTORE_OWNER_SIGNED_OFF',
      'SUCCESS',
    );
    try {
      await this.writeJob({
        ...job,
        status: 'RUNNING',
        checklist,
        updatedAt: new Date().toISOString(),
      });
      await this.maintenance.updatePhase('RESUMING');
      await this.runRuntime(() => finalizeRestore(id));
      await this.workloads.invalidateFinanceExportsAfterRestore();
      await this.workloads.resumeWorkers();
      const released: RestoreJob = {
        ...job,
        status: 'RELEASED',
        checklist,
        signedOffAt: new Date().toISOString(),
        recoveryTokenHash: undefined,
        recoveryTokenExpiresAt: undefined,
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(released);
      await this.maintenance.leave();
      return { data: this.publicJob(released) };
    } catch (error) {
      try {
        await this.workloads.pauseWorkers();
      } catch {
        /* Keep quarantine closed. */
      }
      try {
        await this.maintenance.updatePhase('QUARANTINED');
      } catch {
        /* Existing marker blocks traffic. */
      }
      const journal = await this.readJournal(id).catch(() => null);
      const retryableSignoff = journal?.jobId === id && journal.phase === 'RELEASED';
      const quarantined: RestoreJob = {
        ...job,
        status: retryableSignoff ? 'AWAITING_OWNER_SIGNOFF' : 'QUARANTINED',
        checklist,
        failureCode: retryableSignoff ? 'SYSTEM_BACKUP_RELEASE_RETRY_REQUIRED' : safeCode(error),
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(quarantined);
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_QUARANTINED' });
    }
  }

  async rollbackWithCapability(
    id: string,
    token: string | undefined,
    reasonRaw: string,
    confirmationText: string,
  ) {
    const job = await this.readJob(id);
    this.verifyToken(job, token);
    const reason = reasonRaw.trim();
    if (reason.length < 8 || reason.length > 240)
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_REASON_INVALID' });
    if (job.status !== 'AWAITING_OWNER_SIGNOFF' && job.status !== 'QUARANTINED')
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_NOT_ROLLBACKABLE' });
    if (!job.backupId || confirmationText !== 'ROLLBACK ' + job.backupId)
      throw new BadRequestException({ code: 'SYSTEM_BACKUP_CONFIRMATION_MISMATCH' });
    const journalBeforeRollback = await this.readJournal(id);
    if (journalBeforeRollback?.jobId === id && journalBeforeRollback.phase === 'RELEASED') {
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_ALREADY_SIGNED_OFF' });
    }
    if (
      !this.maintenance.isActive ||
      this.maintenance.currentMarker?.jobId !== id ||
      this.maintenance.currentMarker?.mode !== 'RESTORE'
    )
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_NOT_IN_QUARANTINE' });
    try {
      await this.workloads.pauseWorkers();
      await this.workloads.disconnectDatabase();
      const journal = await this.readJournal(id);
      if (journal && journal.phase !== 'ROLLED_BACK')
        await this.runRuntime(() => recoverRestore(id), true);
      await this.workloads.reconnectDatabase();
      const rolledBack: RestoreJob = {
        ...job,
        reason,
        status: journal ? 'ROLLED_BACK' : 'FAILED',
        failureCode: journal ? undefined : 'SYSTEM_BACKUP_RESTORE_ABORTED_BEFORE_SWAP',
        updatedAt: new Date().toISOString(),
        recoveryTokenHash: undefined,
        recoveryTokenExpiresAt: undefined,
      };
      await this.recordAudit(
        rolledBack,
        journal ? 'SYSTEM_BACKUP_RESTORE_ROLLED_BACK' : 'SYSTEM_BACKUP_RESTORE_ABORTED',
        'SUCCESS',
      );
      await this.writeJob(rolledBack);
      await this.maintenance.updatePhase('RESUMING');
      await this.workloads.resumeWorkers();
      await this.maintenance.leave();
      return { data: this.publicJob(rolledBack) };
    } catch (error) {
      const quarantined: RestoreJob = {
        ...job,
        reason,
        status: 'QUARANTINED',
        failureCode: safeCode(error),
        updatedAt: new Date().toISOString(),
      };
      try {
        await this.writeJob(quarantined);
      } catch {
        /* Marker remains the safety control. */
      }
      try {
        await this.maintenance.updatePhase('QUARANTINED');
      } catch {
        /* Marker remains active. */
      }
      throw new ConflictException({ code: 'SYSTEM_BACKUP_RESTORE_QUARANTINED' });
    }
  }

  private async resumePendingUploads(): Promise<void> {
    await this.ensureDirectories();
    const names = (await readdir(this.jobsDirectory())).filter((name) =>
      /^[0-9a-f-]{36}\.json$/.test(name),
    );
    const referenced = new Set<string>();
    for (const name of names) {
      const job = await this.readJob(name.slice(0, -5));
      if (job.uploadPath) referenced.add(resolve(job.uploadPath));
      if (job.status !== 'VERIFYING') continue;
      try {
        const info = await lstat(job.uploadPath);
        if (info.isSymbolicLink() || !info.isFile() || info.size !== job.bundleBytes)
          throw new Error('SYSTEM_BACKUP_UPLOAD_INVALID');
        const verified = await verifyBackup(job.uploadPath);
        const updated: RestoreJob = {
          ...job,
          backupId: verified.backupId,
          applicationVersion: verified.applicationVersion,
          schemaVersion: verified.schemaVersion,
          restoreCompatible: verified.restoreCompatible,
          status: verified.restoreCompatible ? 'VERIFIED' : 'REJECTED',
          updatedAt: new Date().toISOString(),
        };
        if (
          updated.status === 'VERIFIED' &&
          process.env.BACKUP_RESTORE_ENABLED === 'true' &&
          process.env.BACKUP_RESTORE_TOPOLOGY_CONFIRMED === 'true'
        ) {
          try {
            const preflight = await preflightRestore(job.uploadPath);
            updated.restoreAvailable = preflight.status === 'RESTORE_PREFLIGHT_READY';
            if (!updated.restoreAvailable)
              updated.restoreUnavailableReason = 'SYSTEM_BACKUP_RESTORE_PREFLIGHT_FAILED';
          } catch (error) {
            updated.restoreUnavailableReason = safeCode(error);
          }
        } else if (updated.status === 'VERIFIED') {
          updated.restoreAvailable = false;
          updated.restoreUnavailableReason = 'SYSTEM_BACKUP_RESTORE_UNAVAILABLE';
        }
        if (updated.status === 'REJECTED') {
          updated.failureCode = 'SYSTEM_BACKUP_NOT_RESTORE_COMPATIBLE';
          await rm(job.uploadPath, { force: true });
        }
        await this.writeJob(updated);
        await this.recordAudit(
          updated,
          updated.status === 'VERIFIED'
            ? 'SYSTEM_BACKUP_RESTORE_UPLOAD_VERIFIED'
            : 'SYSTEM_BACKUP_RESTORE_UPLOAD_REJECTED',
          updated.status === 'VERIFIED' ? 'SUCCESS' : 'FAILED',
        );
      } catch (error) {
        const rejected: RestoreJob = {
          ...job,
          status: 'REJECTED',
          failureCode: safeCode(error),
          updatedAt: new Date().toISOString(),
        };
        await this.writeJob(rejected);
        await rm(job.uploadPath, { force: true }).catch(() => undefined);
        try {
          await this.recordAudit(rejected, 'SYSTEM_BACKUP_RESTORE_UPLOAD_REJECTED', 'FAILED');
        } catch {
          /* Keep local rejection state. */
        }
      }
    }
    const orphanCutoff = Date.now() - 60 * 60 * 1000;
    for (const name of await readdir(this.uploadsDirectory())) {
      const path = resolve(this.uploadsDirectory(), name);
      if (referenced.has(path)) continue;
      try {
        const info = await lstat(path);
        if (!info.isSymbolicLink() && info.isFile() && info.mtimeMs < orphanCutoff)
          await rm(path, { force: true });
      } catch {
        /* Ignore transient cleanup races. */
      }
    }
  }

  private async recoverInterruptedRestoreJobs(): Promise<void> {
    await this.ensureDirectories();
    const journal = await this.readJournal();
    const terminalJournal = journal?.phase === 'RELEASED' || journal?.phase === 'ROLLED_BACK';
    if (journal && !terminalJournal) {
      throw new Error('SYSTEM_BACKUP_RESTORE_JOURNAL_WITHOUT_MAINTENANCE_MARKER');
    }
    const names = (await readdir(this.jobsDirectory())).filter(
      (name) => name.endsWith('.json') && /^[0-9a-f-]{36}$/.test(name.slice(0, -5)),
    );
    for (const name of names) {
      const job = await this.readJob(name.slice(0, -5));
      if (journal?.jobId === job.id && terminalJournal) {
        const terminalStatus = journal.phase === 'RELEASED' ? 'RELEASED' : 'ROLLED_BACK';
        if (job.status !== terminalStatus) {
          const terminal: RestoreJob = {
            ...job,
            status: terminalStatus,
            recoveryTokenHash: undefined,
            recoveryTokenExpiresAt: undefined,
            updatedAt: new Date().toISOString(),
          };
          await this.writeJob(terminal);
          await this.recordAudit(
            terminal,
            journal.phase === 'RELEASED'
              ? 'SYSTEM_BACKUP_RESTORE_RELEASED'
              : 'SYSTEM_BACKUP_RESTORE_ROLLED_BACK',
            'SUCCESS',
          );
        }
        continue;
      }
      if (job.status !== 'QUEUED' && job.status !== 'RUNNING') continue;
      const interrupted: RestoreJob = {
        ...job,
        status: 'FAILED',
        failureCode: 'SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP',
        recoveryTokenHash: undefined,
        recoveryTokenExpiresAt: undefined,
        updatedAt: new Date().toISOString(),
      };
      await this.writeJob(interrupted);
      try {
        await this.recordAudit(
          interrupted,
          'SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP',
          'FAILED',
        );
      } catch {
        await this.writeJob({
          ...interrupted,
          failureCode: 'SYSTEM_BACKUP_AUDIT_UNAVAILABLE',
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }

  async onModuleInit(): Promise<void> {
    const marker = this.maintenance.currentMarker;
    if (!marker || !this.maintenance.isActive) {
      await this.resumePendingUploads().catch(() => undefined);
      await this.recoverInterruptedRestoreJobs();
      return;
    }
    if (marker.mode !== 'RESTORE') return;
    try {
      const job = await this.readJob(marker.jobId);
      const journal = await this.readJournal(marker.jobId);
      if (journal?.jobId === marker.jobId && journal.phase === 'SWAP_COMPLETE') {
        await this.workloads.reconnectDatabase();
        const awaiting: RestoreJob = {
          ...job,
          status: 'AWAITING_OWNER_SIGNOFF',
          quarantinedOutboxCount: journal.quarantinedOutboxCount ?? 0,
          updatedAt: new Date().toISOString(),
        };
        await this.recordAudit(awaiting, 'SYSTEM_BACKUP_RESTORED_AWAITING_SIGNOFF', 'SUCCESS');
        await this.writeJob(awaiting);
        await this.maintenance.updatePhase('AWAITING_OWNER_SIGNOFF');
      } else if (journal?.jobId === marker.jobId && journal.phase === 'RELEASED') {
        await this.workloads.reconnectDatabase();
        await this.maintenance.updatePhase('RESUMING');
        await this.workloads.resumeWorkers();
        await this.writeJob({
          ...job,
          status: 'RELEASED',
          recoveryTokenHash: undefined,
          recoveryTokenExpiresAt: undefined,
          updatedAt: new Date().toISOString(),
        });
        await this.maintenance.leave();
      } else if (journal?.jobId === marker.jobId && journal.phase === 'ROLLED_BACK') {
        await this.workloads.reconnectDatabase();
        const rolledBack: RestoreJob = {
          ...job,
          status: 'ROLLED_BACK',
          recoveryTokenHash: undefined,
          recoveryTokenExpiresAt: undefined,
          updatedAt: new Date().toISOString(),
        };
        await this.recordAudit(rolledBack, 'SYSTEM_BACKUP_RESTORE_ROLLED_BACK', 'SUCCESS');
        await this.writeJob(rolledBack);
        await this.maintenance.updatePhase('RESUMING');
        await this.workloads.resumeWorkers();
        await this.maintenance.leave();
      } else if (!journal) {
        await this.workloads.reconnectDatabase();
        const failed: RestoreJob = {
          ...job,
          status: 'FAILED',
          failureCode: 'SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP',
          updatedAt: new Date().toISOString(),
        };
        await this.recordAudit(failed, 'SYSTEM_BACKUP_RESTORE_FAILED', 'FAILED');
        await this.writeJob(failed);
        await this.maintenance.updatePhase('RESUMING');
        await this.workloads.resumeWorkers();
        await this.maintenance.leave();
      } else {
        await this.writeJob({
          ...job,
          status: 'QUARANTINED',
          failureCode: 'SYSTEM_BACKUP_RESTORE_INTERRUPTED',
          updatedAt: new Date().toISOString(),
        });
        await this.maintenance.updatePhase('QUARANTINED');
      }
    } catch {
      try {
        await this.workloads.pauseWorkers();
      } catch {
        /* Keep workers paused when recovery is incomplete. */
      }
      try {
        const job = await this.readJob(marker.jobId);
        const journal = await this.readJournal(marker.jobId);
        const retryableRelease = journal?.jobId === marker.jobId && journal.phase === 'RELEASED';
        await this.writeJob({
          ...job,
          status: retryableRelease ? 'AWAITING_OWNER_SIGNOFF' : 'QUARANTINED',
          failureCode: retryableRelease
            ? 'SYSTEM_BACKUP_RELEASE_RETRY_REQUIRED'
            : 'SYSTEM_BACKUP_RESTORE_INTERRUPTED',
          updatedAt: new Date().toISOString(),
        });
      } catch {
        /* Keep the durable maintenance marker even if the job record is unavailable. */
      }
      await this.maintenance.updatePhase('QUARANTINED').catch(() => undefined);
    }
  }
}
