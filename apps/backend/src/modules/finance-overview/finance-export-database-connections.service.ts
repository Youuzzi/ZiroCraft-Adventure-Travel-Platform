import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createDatabaseClient, isRuntimeMaintenanceActive } from '@zirocraft/database';

type FinanceExportDatabaseClient = ReturnType<typeof createDatabaseClient>;

export const FINANCE_EXPORT_QUEUE_ROLE = 'nun_finance_export_worker';
export const FINANCE_EXPORT_READER_ROLE = 'nun_finance_export_reader';

export function assertFinanceExportDatabaseRole(
  actual: string | undefined,
  expected: string,
): void {
  if (actual !== expected) throw new Error('FINANCE_EXPORT_DATABASE_ROLE_MISMATCH');
}

@Injectable()
export class FinanceExportDatabaseConnections implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FinanceExportDatabaseConnections.name);
  private queueClient: FinanceExportDatabaseClient | undefined;
  private readerClient: FinanceExportDatabaseClient | undefined;
  private configured = false;
  private connected = false;
  private paused = false;

  get isConfigured(): boolean {
    return this.configured;
  }
  get isConnected(): boolean {
    return this.connected;
  }

  get queue(): FinanceExportDatabaseClient {
    if (!this.connected || !this.queueClient)
      throw new Error('FINANCE_EXPORT_QUEUE_DATABASE_UNAVAILABLE');
    return this.queueClient;
  }

  get reader(): FinanceExportDatabaseClient {
    if (!this.connected || !this.readerClient)
      throw new Error('FINANCE_EXPORT_READER_DATABASE_UNAVAILABLE');
    return this.readerClient;
  }

  async onModuleInit(): Promise<void> {
    const queueUrl = process.env.FINANCE_EXPORT_WORKER_DATABASE_URL?.trim();
    const readerUrl = process.env.FINANCE_EXPORT_READER_DATABASE_URL?.trim();
    if (!queueUrl && !readerUrl) {
      this.logger.warn(
        'Finance export database connections are disabled; dedicated queue and reader credentials are not configured',
      );
      return;
    }
    if (!queueUrl || !readerUrl) {
      throw new Error('FINANCE_EXPORT_WORKER_DATABASE_URL_AND_READER_DATABASE_URL_REQUIRED');
    }
    this.configured = true;
    if (await isRuntimeMaintenanceActive()) {
      this.paused = true;
      this.logger.warn(
        'Finance export database connections remain paused while runtime maintenance is active',
      );
      return;
    }
    await this.connect();
  }

  async connect(): Promise<void> {
    if (!this.configured || this.connected) return;
    if (this.queueClient || this.readerClient)
      throw new Error('FINANCE_EXPORT_DATABASE_DISCONNECT_UNCONFIRMED');
    if (this.paused) throw new Error('FINANCE_EXPORT_DATABASE_CONNECTIONS_PAUSED');
    const queueUrl = process.env.FINANCE_EXPORT_WORKER_DATABASE_URL?.trim();
    const readerUrl = process.env.FINANCE_EXPORT_READER_DATABASE_URL?.trim();
    if (!queueUrl || !readerUrl)
      throw new Error('FINANCE_EXPORT_DEDICATED_DATABASE_CREDENTIALS_REQUIRED');

    const queue = createDatabaseClient(queueUrl);
    const reader = createDatabaseClient(readerUrl);
    this.queueClient = queue;
    this.readerClient = reader;
    try {
      await queue.$connect();
      await reader.$connect();
      const [queueIdentity, readerIdentity] = await Promise.all([
        queue.$queryRawUnsafe<Array<{ current_user: string }>>('SELECT current_user'),
        reader.$queryRawUnsafe<Array<{ current_user: string }>>('SELECT current_user'),
      ]);
      assertFinanceExportDatabaseRole(queueIdentity[0]?.current_user, FINANCE_EXPORT_QUEUE_ROLE);
      assertFinanceExportDatabaseRole(readerIdentity[0]?.current_user, FINANCE_EXPORT_READER_ROLE);
      this.connected = true;
    } catch (error) {
      const cleanup = await Promise.allSettled([queue.$disconnect(), reader.$disconnect()]);
      if (cleanup.every((result) => result.status === 'fulfilled')) {
        this.queueClient = undefined;
        this.readerClient = undefined;
      }
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    const clients = [this.queueClient, this.readerClient].filter(
      (client): client is FinanceExportDatabaseClient => client !== undefined,
    );
    this.connected = false;
    const results = await Promise.allSettled(clients.map((client) => client.$disconnect()));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed?.status === 'rejected') {
      throw new Error('FINANCE_EXPORT_DATABASE_DISCONNECT_FAILED');
    }
    this.queueClient = undefined;
    this.readerClient = undefined;
  }

  async pauseForMaintenance(): Promise<void> {
    this.paused = true;
    await this.disconnect();
  }

  async resumeAfterMaintenance(): Promise<void> {
    this.paused = false;
    await this.connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.disconnect();
  }
}
