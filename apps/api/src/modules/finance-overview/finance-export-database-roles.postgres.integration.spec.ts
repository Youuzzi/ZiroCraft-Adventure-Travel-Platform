import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabaseClient, PrismaService } from '@zirocraft/database';

const enabled = process.env.FINANCE_EXPORT_ROLE_INTEGRATION === '1' && Boolean(process.env.DATABASE_URL);
describe.skipIf(!enabled)('Finance export actual restricted PostgreSQL logins', () => {
  let admin: PrismaService | undefined;
  let worker: ReturnType<typeof createDatabaseClient> | undefined;
  let reader: ReturnType<typeof createDatabaseClient> | undefined;

  beforeAll(async () => {
    admin = new PrismaService();
    await admin.$connect();
    const workerPassword = randomBytes(32).toString('hex');
    const readerPassword = randomBytes(32).toString('hex');
    await admin.$executeRawUnsafe("ALTER ROLE nun_finance_export_worker PASSWORD '" + workerPassword + "'");
    await admin.$executeRawUnsafe("ALTER ROLE nun_finance_export_reader PASSWORD '" + readerPassword + "'");
    const workerUrl = new URL(process.env.DATABASE_URL!);
    workerUrl.username = 'nun_finance_export_worker';
    workerUrl.password = workerPassword;
    const readerUrl = new URL(process.env.DATABASE_URL!);
    readerUrl.username = 'nun_finance_export_reader';
    readerUrl.password = readerPassword;
    worker = createDatabaseClient(workerUrl.toString());
    reader = createDatabaseClient(readerUrl.toString());
    await Promise.all([worker.$connect(), reader.$connect()]);
  }, 30_000);

  afterAll(async () => {
    await Promise.all([worker?.$disconnect(), reader?.$disconnect(), admin?.$disconnect()]);
  });

  it('connects as the exact dedicated worker and reader PostgreSQL roles', async () => {
    const [workerIdentity, readerIdentity] = await Promise.all([
      worker!.$queryRawUnsafe<Array<{ current_user: string }>>('SELECT current_user'),
      reader!.$queryRawUnsafe<Array<{ current_user: string }>>('SELECT current_user'),
    ]);
    expect(workerIdentity[0]?.current_user).toBe('nun_finance_export_worker');
    expect(readerIdentity[0]?.current_user).toBe('nun_finance_export_reader');
  });

  it('allows only the worker to call lease and cleanup functions without direct job-table access', async () => {
    await expect(worker!.$queryRawUnsafe('SELECT * FROM claim_finance_report_export_job($1::varchar,$2::integer)', 'ci-real-login', 120))
      .resolves.toBeDefined();
    await expect(worker!.$queryRawUnsafe('SELECT * FROM list_expired_finance_report_export_jobs($1::integer)', 10))
      .resolves.toBeDefined();
    await expect(worker!.$queryRawUnsafe('SELECT invalidate_finance_report_export_jobs_after_restore($1::varchar)', 'ci-real-login'))
      .resolves.toBeDefined();
    await expect(worker!.$queryRawUnsafe('SELECT id FROM finance_report_export_jobs LIMIT 1')).rejects.toThrow();
    await expect(reader!.$queryRawUnsafe('SELECT * FROM claim_finance_report_export_job($1::varchar,$2::integer)', 'ci-reader', 120))
      .rejects.toThrow();
    await expect(reader!.$queryRawUnsafe('SELECT * FROM list_expired_finance_report_export_jobs($1::integer)', 10))
      .rejects.toThrow();
    await expect(reader!.$queryRawUnsafe('SELECT invalidate_finance_report_export_jobs_after_restore($1::varchar)', 'ci-reader'))
      .rejects.toThrow();
  });

  it('limits reader login to allowlisted report columns and denies sensitive tables and writes', async () => {
    await expect(reader!.$queryRawUnsafe('SELECT id,status,created_at FROM bookings WHERE false')).resolves.toBeDefined();
    await expect(reader!.$queryRawUnsafe('SELECT id FROM users LIMIT 1')).rejects.toThrow();
    await expect(reader!.$queryRawUnsafe('SELECT id FROM finance_report_export_jobs LIMIT 1')).rejects.toThrow();
    await expect(reader!.$executeRawUnsafe("UPDATE bookings SET status='CANCELLED' WHERE false")).rejects.toThrow();
    await expect(worker!.$queryRawUnsafe('SELECT id FROM bookings LIMIT 1')).rejects.toThrow();
  });
});
