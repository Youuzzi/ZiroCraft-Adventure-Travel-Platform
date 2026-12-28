import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDatabaseClient, PrismaService } from '@zirocraft/database';
import { FinanceExportDatabaseConnections } from '../../../../src/modules/finance-overview/finance-export-database-connections.service.js';
import { FinanceExportArtifactStorage } from '../../../../src/modules/finance-overview/finance-export-artifact-storage.service.js';
import { FinanceOverviewService } from '../../../../src/modules/finance-overview/finance-overview.service.js';
import { FinanceReportService } from '../../../../src/modules/finance-overview/finance-report.service.js';
import { FinanceReportExportService } from '../../../../src/modules/finance-overview/finance-report-export.service.js';
import { FinanceReportExportWorker } from '../../../../src/modules/finance-overview/finance-report-export.worker.js';

const enabled =
  process.env.FINANCE_EXPORT_ROLE_INTEGRATION === '1' && Boolean(process.env.DATABASE_URL);
describe.skipIf(!enabled)('Finance export actual restricted PostgreSQL logins', () => {
  let admin: PrismaService | undefined;
  let worker: ReturnType<typeof createDatabaseClient> | undefined;
  let reader: ReturnType<typeof createDatabaseClient> | undefined;
  let exportConnections: FinanceExportDatabaseConnections | undefined;
  let exportStorage: FinanceExportArtifactStorage | undefined;
  let exportService: FinanceReportExportService | undefined;
  let exportWorker: FinanceReportExportWorker | undefined;
  let exportUserId: string | undefined;
  let exportJobId: string | undefined;
  let storageRoot: string | undefined;
  const previousEnv = new Map<string, string | undefined>();
  const setEnv = (key: string, value: string) => {
    if (!previousEnv.has(key)) previousEnv.set(key, process.env[key]);
    process.env[key] = value;
  };

  beforeAll(async () => {
    admin = new PrismaService();
    await admin.$connect();
    const workerPassword = randomBytes(32).toString('hex');
    const readerPassword = randomBytes(32).toString('hex');
    await admin.$executeRawUnsafe(
      "ALTER ROLE nun_finance_export_worker PASSWORD '" + workerPassword + "'",
    );
    await admin.$executeRawUnsafe(
      "ALTER ROLE nun_finance_export_reader PASSWORD '" + readerPassword + "'",
    );
    const workerUrl = new URL(process.env.DATABASE_URL!);
    workerUrl.username = 'nun_finance_export_worker';
    workerUrl.password = workerPassword;
    const readerUrl = new URL(process.env.DATABASE_URL!);
    readerUrl.username = 'nun_finance_export_reader';
    readerUrl.password = readerPassword;
    worker = createDatabaseClient(workerUrl.toString());
    reader = createDatabaseClient(readerUrl.toString());
    await Promise.all([worker.$connect(), reader.$connect()]);

    setEnv('FINANCE_EXPORT_WORKER_DATABASE_URL', workerUrl.toString());
    setEnv('FINANCE_EXPORT_READER_DATABASE_URL', readerUrl.toString());
    setEnv('FINANCE_EXPORT_INSTALLATION_ID', 'ci-export-e2e');
    storageRoot = await mkdtemp(join(tmpdir(), 'nun-finance-export-e2e-'));
    const exportRoot = join(storageRoot, 'exports');
    const backupRoot = join(storageRoot, 'backup');
    const mediaRoot = join(storageRoot, 'media');
    await Promise.all([
      mkdir(exportRoot, { mode: 0o700 }),
      mkdir(backupRoot, { mode: 0o700 }),
      mkdir(mediaRoot, { mode: 0o700 }),
    ]);
    setEnv('FINANCE_EXPORT_STORAGE_ROOT', exportRoot);
    setEnv('BACKUP_STORAGE_ROOT', backupRoot);
    setEnv('MEDIA_STORAGE_ROOT', mediaRoot);
    setEnv('FINANCE_EXPORT_ENCRYPTION_KEY_V1', randomBytes(32).toString('base64'));
    setEnv('FINANCE_EXPORT_ENCRYPTION_ACTIVE_KEY_VERSION', 'v1');

    exportConnections = new FinanceExportDatabaseConnections();
    await exportConnections.onModuleInit();
    exportStorage = new FinanceExportArtifactStorage();
    await exportStorage.assertReady();
    const reports = new FinanceReportService(new FinanceOverviewService(admin!));
    exportService = new FinanceReportExportService(
      admin!,
      reports,
      exportStorage,
      { record: vi.fn() } as never,
      exportConnections,
    );
    exportWorker = new FinanceReportExportWorker(exportConnections, reports, exportStorage);
  }, 30_000);

  afterAll(async () => {
    if (admin && exportJobId) {
      const rows = await admin
        .$queryRawUnsafe<
          Array<{ idempotency_record_id: string }>
        >('SELECT idempotency_record_id FROM finance_report_export_jobs WHERE id=$1::uuid', exportJobId)
        .catch(() => []);
      await admin
        .$executeRawUnsafe('DELETE FROM finance_report_export_jobs WHERE id=$1::uuid', exportJobId)
        .catch(() => undefined);
      if (rows[0])
        await admin
          .$executeRawUnsafe(
            'DELETE FROM idempotency_records WHERE id=$1::uuid',
            rows[0].idempotency_record_id,
          )
          .catch(() => undefined);
    }
    if (admin && exportUserId) {
      await admin
        .$executeRawUnsafe('DELETE FROM users WHERE id=$1::uuid', exportUserId)
        .catch(() => undefined);
    }
    await exportStorage?.deleteAllArtifacts().catch(() => undefined);
    await exportConnections?.onModuleDestroy().catch(() => undefined);
    await Promise.all([worker?.$disconnect(), reader?.$disconnect(), admin?.$disconnect()]);
    if (storageRoot) await rm(storageRoot, { recursive: true, force: true });
    for (const [key, value] of previousEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }, 30_000);

  it('creates, processes and downloads a CSV through real restricted worker and reader logins', async () => {
    exportUserId = randomUUID();
    await admin!.$executeRawUnsafe(
      "INSERT INTO users(id,email,normalized_email,display_name,password_hash,status) VALUES ($1::uuid,$2,$2,$3,$4,'ACTIVE')",
      exportUserId,
      exportUserId + '@finance-export-e2e.invalid',
      'Finance Export E2E',
      'ci-placeholder-not-for-auth',
    );
    const body = {
      reportKey: 'recorded-expenses' as const,
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-27T23:59:59.999Z',
      reason: 'Integration test of restricted Finance export worker and reader.',
    };
    const idempotencyKey = 'ci-export-e2e-' + randomUUID();
    const created = await exportService!.create(body, idempotencyKey, exportUserId, {
      requestId: randomUUID(),
    });
    exportJobId = created.id;
    expect(created.status).toBe('QUEUED');
    const replay = await exportService!.create(body, idempotencyKey, exportUserId, {
      requestId: randomUUID(),
    });
    expect(replay.id).toBe(created.id);
    await expect(exportService!.getStatus(created.id, randomUUID())).rejects.toMatchObject({
      response: { code: 'FINANCE_EXPORT_JOB_NOT_FOUND' },
    });

    await exportWorker!.processBatch();
    const completed = await exportService!.getStatus(created.id, exportUserId);
    expect(completed.status).toBe('SUCCEEDED');
    expect(completed.expiresAt).not.toBeNull();
    const file = await exportService!.getDownload(
      created.id,
      exportUserId,
      'Integration test Finance export download.',
      { requestId: randomUUID() },
    );
    const csv = file.content.toString('utf8');
    expect(file.content.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);
    expect(csv).toContain('recordCount');
    expect(csv).not.toContain('.00');
  }, 30_000);

  it('connects as the exact dedicated worker and reader PostgreSQL roles', async () => {
    const [workerIdentity, readerIdentity] = await Promise.all([
      worker!.$queryRawUnsafe<Array<{ current_user: string }>>('SELECT current_user'),
      reader!.$queryRawUnsafe<Array<{ current_user: string }>>('SELECT current_user'),
    ]);
    expect(workerIdentity[0]?.current_user).toBe('nun_finance_export_worker');
    expect(readerIdentity[0]?.current_user).toBe('nun_finance_export_reader');
  });

  it('allows only the worker to call lease and cleanup functions without direct job-table access', async () => {
    await expect(
      worker!.$queryRawUnsafe(
        'SELECT * FROM claim_finance_report_export_job($1::varchar,$2::integer)',
        'ci-real-login',
        120,
      ),
    ).resolves.toBeDefined();
    await expect(
      worker!.$queryRawUnsafe(
        'SELECT * FROM list_expired_finance_report_export_jobs($1::integer)',
        10,
      ),
    ).resolves.toBeDefined();
    await expect(
      worker!.$queryRawUnsafe(
        'SELECT invalidate_finance_report_export_jobs_after_restore($1::varchar)',
        'ci-real-login',
      ),
    ).resolves.toBeDefined();
    await expect(
      worker!.$queryRawUnsafe('SELECT id FROM finance_report_export_jobs LIMIT 1'),
    ).rejects.toThrow();
    await expect(
      reader!.$queryRawUnsafe(
        'SELECT * FROM claim_finance_report_export_job($1::varchar,$2::integer)',
        'ci-reader',
        120,
      ),
    ).rejects.toThrow();
    await expect(
      reader!.$queryRawUnsafe(
        'SELECT * FROM list_expired_finance_report_export_jobs($1::integer)',
        10,
      ),
    ).rejects.toThrow();
    await expect(
      reader!.$queryRawUnsafe(
        'SELECT invalidate_finance_report_export_jobs_after_restore($1::varchar)',
        'ci-reader',
      ),
    ).rejects.toThrow();
  });

  it('limits reader login to allowlisted report columns and denies sensitive tables and writes', async () => {
    await expect(
      reader!.$queryRawUnsafe('SELECT id,status,created_at FROM bookings WHERE false'),
    ).resolves.toBeDefined();
    await expect(reader!.$queryRawUnsafe('SELECT id FROM users LIMIT 1')).rejects.toThrow();
    await expect(
      reader!.$queryRawUnsafe('SELECT id FROM finance_report_export_jobs LIMIT 1'),
    ).rejects.toThrow();
    await expect(
      reader!.$executeRawUnsafe("UPDATE bookings SET status='CANCELLED' WHERE false"),
    ).rejects.toThrow();
    await expect(worker!.$queryRawUnsafe('SELECT id FROM bookings LIMIT 1')).rejects.toThrow();
  });
});
