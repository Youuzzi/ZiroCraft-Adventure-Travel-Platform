import { describe, expect, it } from 'vitest';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('returns a liveness response', () => {
    const controller = new HealthController();

    expect(controller.getLiveness()).toEqual({ status: 'ok' });
  });
});
