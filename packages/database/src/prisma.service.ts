import { Injectable } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';
import { isRuntimeRestoreInProgress } from './runtime-maintenance-state.js';

export function createDatabaseClient(connectionString: string): PrismaClient {
  if (!connectionString.trim()) {
    throw new Error('Database connection string is required');
  }

  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error('DATABASE_URL is required');
    }

    super({
      adapter: new PrismaPg({ connectionString }),
    });
  }

  async onModuleInit(): Promise<void> {
    if (await isRuntimeRestoreInProgress()) return;
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
