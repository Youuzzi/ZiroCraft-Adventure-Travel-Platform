import { Injectable } from '@nestjs/common';
import { createDatabaseClient } from '@zirocraft/database';

export type MediaDeliveryPrismaClient = ReturnType<typeof createDatabaseClient>;

@Injectable()
export class MediaDeliveryDatabase {
  private database: MediaDeliveryPrismaClient | null = null;

  get client(): MediaDeliveryPrismaClient {
    if (!this.database) throw new Error('MEDIA_DELIVERY_DATABASE_NOT_CONNECTED');
    return this.database;
  }

  async connect(connectionString: string): Promise<void> {
    if (this.database) return;
    const client = createDatabaseClient(connectionString);
    await client.$connect();
    this.database = client;
  }

  async disconnect(): Promise<void> {
    if (!this.database) return;
    const client = this.database;
    this.database = null;
    await client.$disconnect();
  }
}
