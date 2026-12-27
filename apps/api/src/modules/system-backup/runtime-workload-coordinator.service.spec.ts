import { describe, expect, it, vi } from 'vitest';
import { RuntimeWorkloadCoordinator } from './runtime-workload-coordinator.service.js';

function worker() {
  return { pauseForMaintenance: vi.fn().mockResolvedValue(undefined), resumeAfterMaintenance: vi.fn().mockResolvedValue(undefined) };
}

describe('RuntimeWorkloadCoordinator', () => {
  it('pauses and resumes Finance export database connections with the other workloads', async () => {
    const prisma = { $disconnect: vi.fn(), $connect: vi.fn() };
    const identityEmail = worker();
    const mediaScan = worker();
    const mediaCleanup = worker();
    const mediaVariant = worker();
    const mediaCache = worker();
    const paymentH3 = worker();
    const whatsapp = worker();
    const financeExport = worker();
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never, identityEmail as never, mediaScan as never, mediaCleanup as never,
      mediaVariant as never, mediaCache as never, paymentH3 as never, whatsapp as never,
      financeExport as never,
    );

    await coordinator.pauseWorkers();
    expect(financeExport.pauseForMaintenance).toHaveBeenCalledOnce();
    expect(financeExport.pauseForMaintenance).toHaveBeenCalledAfter(whatsapp.pauseForMaintenance);

    await coordinator.resumeWorkers();
    expect(financeExport.resumeAfterMaintenance).toHaveBeenCalledOnce();
    expect(financeExport.resumeAfterMaintenance).toHaveBeenCalledAfter(whatsapp.resumeAfterMaintenance);
  });

  it('re-pauses every workload if a later resume fails', async () => {
    const prisma = { $disconnect: vi.fn(), $connect: vi.fn() };
    const workers = Array.from({ length: 8 }, worker);
    workers[7].resumeAfterMaintenance.mockRejectedValue(new Error('reader unavailable'));
    const coordinator = new RuntimeWorkloadCoordinator(
      prisma as never, ...workers as never[],
    );

    await expect(coordinator.resumeWorkers()).rejects.toThrow('reader unavailable');
    for (const item of workers) expect(item.pauseForMaintenance).toHaveBeenCalledOnce();
  });
});
