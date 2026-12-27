import { describe, expect, it, vi } from 'vitest';
import { RuntimeWorkloadCoordinator } from './runtime-workload-coordinator.service.js';

function worker(order?: string[], name?: string) {
  return {
    pauseForMaintenance: vi.fn().mockImplementation(async () => { if (order && name) order.push('pause:' + name); }),
    resumeAfterMaintenance: vi.fn().mockImplementation(async () => { if (order && name) order.push('resume:' + name); }),
  };
}

describe('RuntimeWorkloadCoordinator', () => {
  it('pauses and resumes Finance export database connections with the other workloads', async () => {
    const order: string[] = [];
    const prisma = { $disconnect: vi.fn(), $connect: vi.fn() };
    const workers = ['identity', 'scan', 'cleanup', 'variant', 'cache', 'payment', 'whatsapp', 'finance']
      .map(name => worker(order, name));
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never, workers[0] as never, workers[1] as never, workers[2] as never,
      workers[3] as never, workers[4] as never, workers[5] as never, workers[6] as never,
      workers[7] as never,
    );

    await coordinator.pauseWorkers();
    expect(order.indexOf('pause:finance')).toBeGreaterThan(order.indexOf('pause:whatsapp'));

    order.length = 0;
    await coordinator.resumeWorkers();
    expect(order.indexOf('resume:finance')).toBeGreaterThan(order.indexOf('resume:whatsapp'));
  });

  it('re-pauses every workload if a later resume fails', async () => {
    const prisma = { $disconnect: vi.fn(), $connect: vi.fn() };
    const workers = Array.from({ length: 8 }, () => worker());
    workers[7]!.resumeAfterMaintenance.mockRejectedValue(new Error('reader unavailable'));
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never, workers[0] as never, workers[1] as never, workers[2] as never,
      workers[3] as never, workers[4] as never, workers[5] as never, workers[6] as never,
      workers[7] as never,
    );

    await expect(coordinator.resumeWorkers()).rejects.toThrow('reader unavailable');
    for (const item of workers) expect(item.pauseForMaintenance).toHaveBeenCalledOnce();
  });
});
