import { Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { IdentityEmailDeliveryWorker } from '../identity-access/security/identity-email-delivery.worker.js';
import { MediaCacheInvalidationWorker } from '../media/media-cache-invalidation.worker.js';
import { MediaCleanupWorker } from '../media/media-cleanup.worker.js';
import { MediaScanWorker } from '../media/media-scan.worker.js';
import { MediaVariantWorker } from '../media/media-variant.worker.js';

@Injectable()
export class RuntimeWorkloadCoordinator {
  private readonly workers: Array<{ pauseForMaintenance(): Promise<void>; resumeAfterMaintenance(): Promise<void> | void }>;

  constructor(
    private readonly prisma: PrismaService,
    identityEmail: IdentityEmailDeliveryWorker,
    mediaScan: MediaScanWorker,
    mediaCleanup: MediaCleanupWorker,
    mediaVariant: MediaVariantWorker,
    mediaCache: MediaCacheInvalidationWorker,
  ) {
    this.workers = [identityEmail, mediaScan, mediaCleanup, mediaVariant, mediaCache];
  }

  async pauseWorkers(): Promise<void> {
    const paused: typeof this.workers = [];
    try {
      for (const worker of this.workers) {
        await worker.pauseForMaintenance();
        paused.push(worker);
      }
    } catch (error) {
      for (const worker of paused.reverse()) {
        try { await worker.resumeAfterMaintenance(); } catch { /* Keep original failure; caller leaves maintenance closed. */ }
      }
      throw error;
    }
  }

  async disconnectDatabase(): Promise<void> {
    await this.prisma.$disconnect();
  }

  async reconnectDatabase(): Promise<void> {
    await this.prisma.$connect();
  }

  async resumeWorkers(): Promise<void> {
    const resumed: typeof this.workers = [];
    try {
      for (const worker of this.workers) {
        await worker.resumeAfterMaintenance();
        resumed.push(worker);
      }
    } catch (error) {
      for (const worker of resumed.reverse()) {
        try { await worker.pauseForMaintenance(); } catch { /* Keep workers paused when resume is incomplete. */ }
      }
      throw error;
    }
  }
}
