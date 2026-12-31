import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuntimeMaintenanceService } from '../../../../src/modules/system-backup/runtime-maintenance.service.js';

const originalRoot = process.env.BACKUP_STORAGE_ROOT;
let temporaryRoot: string | undefined;

afterEach(async () => {
  if (originalRoot === undefined) delete process.env.BACKUP_STORAGE_ROOT;
  else process.env.BACKUP_STORAGE_ROOT = originalRoot;
  if (temporaryRoot) await rm(temporaryRoot, { recursive: true, force: true });
  temporaryRoot = undefined;
});

describe('RuntimeMaintenanceService exclusive maintenance fence', () => {
  it('allows only one concurrent restore to acquire the persistent maintenance marker', async () => {
    temporaryRoot = await mkdtemp(join(tmpdir(), 'nun-maintenance-fence-'));
    process.env.BACKUP_STORAGE_ROOT = temporaryRoot;
    const maintenance = new RuntimeMaintenanceService();
    const attempts = await Promise.allSettled([
      maintenance.enter('11111111-1111-4111-8111-111111111111', 'RESTORE'),
      maintenance.enter('22222222-2222-4222-8222-222222222222', 'RESTORE'),
    ]);

    expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = attempts.find((result) => result.status === 'rejected');
    expect(rejected?.status).toBe('rejected');
    if (rejected?.status === 'rejected') {
      expect(rejected.reason).toMatchObject({ message: 'SYSTEM_BACKUP_RESTORE_IN_PROGRESS' });
    }

    const marker = JSON.parse(
      await readFile(join(temporaryRoot, '.runtime-maintenance.json'), 'utf8'),
    ) as {
      jobId: string;
      mode: string;
      phase: string;
    };
    expect([
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    ]).toContain(marker.jobId);
    expect(marker.mode).toBe('RESTORE');
    expect(marker.phase).toBe('MAINTENANCE_ACTIVE');
    await maintenance.leave();
  });

  it('does not replace an existing marker even when the service instance has not loaded it', async () => {
    temporaryRoot = await mkdtemp(join(tmpdir(), 'nun-maintenance-existing-'));
    process.env.BACKUP_STORAGE_ROOT = temporaryRoot;
    const directory = temporaryRoot;
    const existing = {
      version: 1,
      jobId: '33333333-3333-4333-8333-333333333333',
      mode: 'RESTORE',
      phase: 'QUARANTINED',
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await writeFile(join(directory, '.runtime-maintenance.json'), JSON.stringify(existing), {
      mode: 0o600,
    });
    const maintenance = new RuntimeMaintenanceService();

    await expect(
      maintenance.enter('44444444-4444-4444-8444-444444444444', 'RESTORE'),
    ).rejects.toThrow('SYSTEM_BACKUP_RESTORE_IN_PROGRESS');
    expect(
      JSON.parse(await readFile(join(directory, '.runtime-maintenance.json'), 'utf8')),
    ).toEqual(existing);
  });
});
