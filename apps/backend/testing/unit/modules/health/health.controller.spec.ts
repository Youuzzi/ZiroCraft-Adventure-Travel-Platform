import { describe, expect, it, vi } from 'vitest';
import { HealthController } from '../../../../src/modules/health/health.controller.js';

describe('HealthController', () => {
  it('returns a liveness response without depending on the database', () => {
    const controller = new HealthController({
      $queryRaw: vi.fn(),
    } as never);

    expect(controller.getLiveness()).toEqual({ status: 'ok' });
  });

  it('checks database readiness', async () => {
    const query = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
    const controller = new HealthController({
      $queryRaw: query,
    } as never);

    await expect(controller.getReadiness()).resolves.toEqual({ status: 'ok' });
    expect(query).toHaveBeenCalledOnce();
  });
});
