import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import type { RuntimeMaintenanceService } from '../../../../src/modules/system-backup/runtime-maintenance.service.js';
import type { RuntimeWorkloadCoordinator } from '../../../../src/modules/system-backup/runtime-workload-coordinator.service.js';
import { SystemBackupRestoreService } from '../../../../src/modules/system-backup/system-backup-restore.service.js';

const originalRoot = process.env.BACKUP_STORAGE_ROOT;
let temporaryRoot: string | undefined;

afterEach(async () => {
  if (originalRoot === undefined) delete process.env.BACKUP_STORAGE_ROOT;
  else process.env.BACKUP_STORAGE_ROOT = originalRoot;
  if (temporaryRoot) await rm(temporaryRoot, { recursive: true, force: true });
  temporaryRoot = undefined;
});

function createRestoreService() {
  const auditRecord = vi.fn().mockResolvedValue(undefined);
  const prisma = {
    $transaction: vi.fn(async (callback: (tx: object) => Promise<unknown>) => callback({})),
  } as unknown as PrismaService;
  const audit = { record: auditRecord } as unknown as AuditService;
  const maintenance = {
    currentMarker: null,
    isActive: false,
  } as unknown as RuntimeMaintenanceService;
  const workloads = {} as RuntimeWorkloadCoordinator;
  return {
    service: new SystemBackupRestoreService(prisma, audit, maintenance, workloads),
    auditRecord,
  };
}

async function writeQueuedRestore(jobId: string): Promise<void> {
  const directory = join(temporaryRoot!, '.system-backup', 'restores');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const now = new Date().toISOString();
  await writeFile(
    join(directory, jobId + '.json'),
    JSON.stringify({
      id: jobId,
      kind: 'RESTORE',
      status: 'QUEUED',
      actorUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      reason: 'Approved recovery test',
      createdAt: now,
      updatedAt: now,
      uploadPath: join(temporaryRoot!, '.system-backup', 'uploads', 'restore.upload'),
      uploadSha256: 'a'.repeat(64),
      bundleBytes: 100,
      restoreCompatible: true,
      restoreAvailable: true,
    }),
    { mode: 0o600 },
  );
}

describe('SystemBackupRestoreService interrupted pre-swap recovery', () => {
  it('marks a queued restore failed and retryable when no maintenance marker or restore journal exists', async () => {
    temporaryRoot = await mkdtemp(join(tmpdir(), 'nun-restore-recovery-'));
    process.env.BACKUP_STORAGE_ROOT = temporaryRoot;
    const jobId = '11111111-1111-4111-8111-111111111111';
    await writeQueuedRestore(jobId);
    const { service, auditRecord } = createRestoreService();

    await service.onModuleInit();

    const stored = JSON.parse(
      await readFile(join(temporaryRoot, '.system-backup', 'restores', jobId + '.json'), 'utf8'),
    );
    expect(stored.status).toBe('FAILED');
    expect(stored.failureCode).toBe('SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP');
    expect(auditRecord).toHaveBeenCalledOnce();
    expect(auditRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP',
        outcome: 'FAILED',
      }),
    );
  });

  it('does not mistake a previous terminal restore journal for the current queued restore', async () => {
    temporaryRoot = await mkdtemp(join(tmpdir(), 'nun-restore-terminal-journal-'));
    process.env.BACKUP_STORAGE_ROOT = temporaryRoot;
    const jobId = '22222222-2222-4222-8222-222222222222';
    await writeQueuedRestore(jobId);
    const control = join(temporaryRoot, '.system-backup');
    await mkdir(control, { recursive: true, mode: 0o700 });
    await writeFile(
      join(control, 'restore-journal.json'),
      JSON.stringify({
        jobId: '33333333-3333-4333-8333-333333333333',
        phase: 'RELEASED',
      }),
      { mode: 0o600 },
    );
    const { service } = createRestoreService();

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    const stored = JSON.parse(await readFile(join(control, 'restores', jobId + '.json'), 'utf8'));
    expect(stored.status).toBe('FAILED');
    expect(stored.failureCode).toBe('SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP');
  });

  it('fails startup closed when a non-terminal restore journal exists without a job or maintenance marker', async () => {
    temporaryRoot = await mkdtemp(join(tmpdir(), 'nun-restore-orphan-journal-'));
    process.env.BACKUP_STORAGE_ROOT = temporaryRoot;
    const control = join(temporaryRoot, '.system-backup');
    await mkdir(control, { recursive: true, mode: 0o700 });
    await writeFile(
      join(control, 'restore-journal.json'),
      JSON.stringify({
        jobId: '55555555-5555-4555-8555-555555555555',
        phase: 'DATABASE_OLD_RENAMED',
      }),
      { mode: 0o600 },
    );
    const { service } = createRestoreService();

    await expect(service.onModuleInit()).rejects.toThrow(
      'SYSTEM_BACKUP_RESTORE_JOURNAL_WITHOUT_MAINTENANCE_MARKER',
    );
  });
});
