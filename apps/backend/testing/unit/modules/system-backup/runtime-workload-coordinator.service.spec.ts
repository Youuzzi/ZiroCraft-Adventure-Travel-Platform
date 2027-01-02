import { describe, expect, it, vi } from 'vitest';
import { RuntimeWorkloadCoordinator } from '../../../../src/modules/system-backup/runtime-workload-coordinator.service.js';

function worker(order?: string[], name?: string) {
  return {
    isConfigured: true,
    pauseForMaintenance: vi.fn().mockImplementation(async () => {
      if (order && name) order.push('pause:' + name);
    }),
    resumeAfterMaintenance: vi.fn().mockImplementation(async () => {
      if (order && name) order.push('resume:' + name);
    }),
    invalidateAfterRestore: vi.fn().mockImplementation(async () => {
      if (order && name) order.push('invalidate:' + name);
    }),
  };
}

describe('RuntimeWorkloadCoordinator', () => {
  it('drains Finance export before disconnect and reconnects databases before resuming the worker', async () => {
    const order: string[] = [];
    const prisma = { $disconnect: vi.fn(), $connect: vi.fn() };
    const workers = [
      'identity',
      'scan',
      'cleanup',
      'variant',
      'cache',
      'payment',
      'whatsapp',
      'finance-worker',
      'finance-db',
    ].map((name) => worker(order, name));
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never,
      workers[0] as never,
      workers[1] as never,
      workers[2] as never,
      workers[3] as never,
      workers[4] as never,
      workers[5] as never,
      workers[6] as never,
      workers[7] as never,
      workers[8] as never,
      { deleteAllArtifacts: vi.fn() } as never,
    );

    await coordinator.pauseWorkers();
    expect(order.indexOf('pause:finance-worker')).toBeLessThan(order.indexOf('pause:finance-db'));

    order.length = 0;
    await coordinator.resumeWorkers();
    expect(order.indexOf('resume:finance-db')).toBeLessThan(order.indexOf('resume:finance-worker'));
  });

  it('reconnects the dedicated Finance database and invalidates artifacts before the worker resumes', async () => {
    const order: string[] = [];
    const prisma = { $disconnect: vi.fn(), $connect: vi.fn() };
    const workers = [
      'identity',
      'scan',
      'cleanup',
      'variant',
      'cache',
      'payment',
      'whatsapp',
      'finance-worker',
      'finance-db',
    ].map((name) => worker(order, name));
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never,
      workers[0] as never,
      workers[1] as never,
      workers[2] as never,
      workers[3] as never,
      workers[4] as never,
      workers[5] as never,
      workers[6] as never,
      workers[7] as never,
      workers[8] as never,
      { deleteAllArtifacts: vi.fn() } as never,
    );
    await coordinator.invalidateFinanceExportsAfterRestore();
    expect(order.indexOf('resume:finance-db')).toBeLessThan(
      order.indexOf('invalidate:finance-worker'),
    );
  });

  it('keeps restore quarantined when export jobs exist but dedicated connections are unavailable', async () => {
    const prisma = {
      $disconnect: vi.fn(),
      $connect: vi.fn(),
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ count: '1' }]),
    };
    const workers = Array.from({ length: 9 }, () => worker());
    workers[8]!.isConfigured = false;
    const storage = { deleteAllArtifacts: vi.fn() };
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never,
      workers[0] as never,
      workers[1] as never,
      workers[2] as never,
      workers[3] as never,
      workers[4] as never,
      workers[5] as never,
      workers[6] as never,
      workers[7] as never,
      workers[8] as never,
      storage as never,
    );
    await expect(coordinator.invalidateFinanceExportsAfterRestore()).rejects.toThrow(
      'FINANCE_EXPORT_DATABASE_CONNECTIONS_REQUIRED_FOR_RESTORE',
    );
    expect(storage.deleteAllArtifacts).not.toHaveBeenCalled();
  });

  it('cleans orphan artifacts when no active export jobs exist and dedicated connections are absent', async () => {
    const prisma = {
      $disconnect: vi.fn(),
      $connect: vi.fn(),
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ count: '0' }]),
    };
    const workers = Array.from({ length: 9 }, () => worker());
    workers[8]!.isConfigured = false;
    const storage = { deleteAllArtifacts: vi.fn() };
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never,
      workers[0] as never,
      workers[1] as never,
      workers[2] as never,
      workers[3] as never,
      workers[4] as never,
      workers[5] as never,
      workers[6] as never,
      workers[7] as never,
      workers[8] as never,
      storage as never,
    );
    await coordinator.invalidateFinanceExportsAfterRestore();
    expect(storage.deleteAllArtifacts).toHaveBeenCalledOnce();
  });

  it('re-pauses every workload if a later resume fails', async () => {
    const prisma = { $disconnect: vi.fn(), $connect: vi.fn() };
    const workers = Array.from({ length: 9 }, () => worker());
    workers[7]!.resumeAfterMaintenance.mockRejectedValue(new Error('worker resume failed'));
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never,
      workers[0] as never,
      workers[1] as never,
      workers[2] as never,
      workers[3] as never,
      workers[4] as never,
      workers[5] as never,
      workers[6] as never,
      workers[7] as never,
      workers[8] as never,
      { deleteAllArtifacts: vi.fn() } as never,
    );

    await expect(coordinator.resumeWorkers()).rejects.toThrow('worker resume failed');
    for (const item of workers) expect(item.pauseForMaintenance).toHaveBeenCalledOnce();
  });
});
