import { afterEach, describe, expect, it, vi } from 'vitest';

const { createDatabaseClientMock, isRuntimeMaintenanceActiveMock } = vi.hoisted(() => ({
  createDatabaseClientMock: vi.fn(),
  isRuntimeMaintenanceActiveMock: vi.fn(),
}));

vi.mock('@zirocraft/database', () => ({
  createDatabaseClient: createDatabaseClientMock,
  isRuntimeMaintenanceActive: isRuntimeMaintenanceActiveMock,
}));

import {
  assertFinanceExportDatabaseRole,
  FinanceExportDatabaseConnections,
  FINANCE_EXPORT_QUEUE_ROLE,
  FINANCE_EXPORT_READER_ROLE,
} from '../../../../src/modules/finance-overview/finance-export-database-connections.service.js';

const originalQueueUrl = process.env.FINANCE_EXPORT_WORKER_DATABASE_URL;
const originalReaderUrl = process.env.FINANCE_EXPORT_READER_DATABASE_URL;

afterEach(() => {
  if (originalQueueUrl === undefined) delete process.env.FINANCE_EXPORT_WORKER_DATABASE_URL;
  else process.env.FINANCE_EXPORT_WORKER_DATABASE_URL = originalQueueUrl;
  if (originalReaderUrl === undefined) delete process.env.FINANCE_EXPORT_READER_DATABASE_URL;
  else process.env.FINANCE_EXPORT_READER_DATABASE_URL = originalReaderUrl;
  vi.resetAllMocks();
});

describe('Finance export database identities', () => {
  it('pins queue and reader to distinct dedicated PostgreSQL roles', () => {
    expect(FINANCE_EXPORT_QUEUE_ROLE).toBe('nun_finance_export_worker');
    expect(FINANCE_EXPORT_READER_ROLE).toBe('nun_finance_export_reader');
    expect(FINANCE_EXPORT_QUEUE_ROLE).not.toBe(FINANCE_EXPORT_READER_ROLE);
  });

  it('accepts only the exact connected database identity', () => {
    expect(() =>
      assertFinanceExportDatabaseRole(FINANCE_EXPORT_QUEUE_ROLE, FINANCE_EXPORT_QUEUE_ROLE),
    ).not.toThrow();
    expect(() =>
      assertFinanceExportDatabaseRole(FINANCE_EXPORT_READER_ROLE, FINANCE_EXPORT_READER_ROLE),
    ).not.toThrow();
    expect(() => assertFinanceExportDatabaseRole('api_owner', FINANCE_EXPORT_READER_ROLE)).toThrow(
      'FINANCE_EXPORT_DATABASE_ROLE_MISMATCH',
    );
    expect(() => assertFinanceExportDatabaseRole(undefined, FINANCE_EXPORT_QUEUE_ROLE)).toThrow(
      'FINANCE_EXPORT_DATABASE_ROLE_MISMATCH',
    );
  });

  it('keeps dedicated connections closed when startup detects an active maintenance marker', async () => {
    process.env.FINANCE_EXPORT_WORKER_DATABASE_URL = 'postgresql://queue';
    process.env.FINANCE_EXPORT_READER_DATABASE_URL = 'postgresql://reader';
    isRuntimeMaintenanceActiveMock.mockResolvedValue(true);
    const service = new FinanceExportDatabaseConnections();

    await service.onModuleInit();

    expect(service.isConfigured).toBe(true);
    expect(service.isConnected).toBe(false);
    expect(createDatabaseClientMock).not.toHaveBeenCalled();
    expect(() => service.queue).toThrow('FINANCE_EXPORT_QUEUE_DATABASE_UNAVAILABLE');
  });

  it('fails maintenance pause closed when a dedicated database disconnect fails and permits a safe retry', async () => {
    process.env.FINANCE_EXPORT_WORKER_DATABASE_URL = 'postgresql://queue';
    process.env.FINANCE_EXPORT_READER_DATABASE_URL = 'postgresql://reader';
    isRuntimeMaintenanceActiveMock.mockResolvedValue(false);
    const client = (role: string) => ({
      $connect: vi.fn().mockResolvedValue(undefined),
      $disconnect: vi.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ current_user: role }]),
    });
    const queue = client(FINANCE_EXPORT_QUEUE_ROLE);
    const reader = client(FINANCE_EXPORT_READER_ROLE);
    queue.$disconnect.mockRejectedValueOnce(new Error('socket still open'));
    createDatabaseClientMock.mockReturnValueOnce(queue).mockReturnValueOnce(reader);
    const service = new FinanceExportDatabaseConnections();

    await service.onModuleInit();
    await expect(service.pauseForMaintenance()).rejects.toThrow(
      'FINANCE_EXPORT_DATABASE_DISCONNECT_FAILED',
    );
    expect(service.isConnected).toBe(false);
    expect(() => service.queue).toThrow('FINANCE_EXPORT_QUEUE_DATABASE_UNAVAILABLE');
    await expect(service.connect()).rejects.toThrow(
      'FINANCE_EXPORT_DATABASE_DISCONNECT_UNCONFIRMED',
    );

    await service.pauseForMaintenance();
    expect(queue.$disconnect).toHaveBeenCalledTimes(2);
    expect(reader.$disconnect).toHaveBeenCalledTimes(2);
  });

  it('reconnects only when the maintenance coordinator resumes the service', async () => {
    process.env.FINANCE_EXPORT_WORKER_DATABASE_URL = 'postgresql://queue';
    process.env.FINANCE_EXPORT_READER_DATABASE_URL = 'postgresql://reader';
    isRuntimeMaintenanceActiveMock.mockResolvedValue(true);
    const client = (role: string) => ({
      $connect: vi.fn().mockResolvedValue(undefined),
      $disconnect: vi.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ current_user: role }]),
    });
    const queue = client(FINANCE_EXPORT_QUEUE_ROLE);
    const reader = client(FINANCE_EXPORT_READER_ROLE);
    createDatabaseClientMock.mockReturnValueOnce(queue).mockReturnValueOnce(reader);
    const service = new FinanceExportDatabaseConnections();

    await service.onModuleInit();
    await service.resumeAfterMaintenance();

    expect(service.isConnected).toBe(true);
    expect(queue.$connect).toHaveBeenCalledOnce();
    expect(reader.$connect).toHaveBeenCalledOnce();
  });
});
