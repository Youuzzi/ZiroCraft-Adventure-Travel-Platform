import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive } from '@zirocraft/database';
import { FinanceExportDatabaseConnections } from './finance-export-database-connections.service.js';
import { FinanceExportArtifactStorage } from './finance-export-artifact-storage.service.js';
import { FinanceReportService, type FinanceReportKey } from './finance-report.service.js';

type ClaimedJob = { id: string; report_key: string; normalized_filters: unknown; attempt_count: number; lease_token: string };
type ReportRow = Record<string, unknown>;

const POLL_INTERVAL_MS = 5_000;
const LEASE_SECONDS = 120;
const HEARTBEAT_INTERVAL_MS = 30_000;
const DRAIN_TIMEOUT_MS = 120_000;
const MAX_ROWS = 5_000;
const COLUMNS: Record<FinanceReportKey, readonly string[]> = {
  'booking-value': ['currency', 'bookingStatus', 'amount', 'bookingCount'],
  'recognized-inflow': ['currency', 'amount', 'recordCount'],
  'outstanding-obligation': ['currency', 'amount', 'bookingCount'],
  'refund-outflow': ['currency', 'amount', 'recordCount'],
  'exceptional-refund-cash-out': ['currency', 'amount', 'recordCount'],
  'payment-exception-return-cash-out': ['currency', 'amount', 'recordCount'],
  'recorded-expenses': ['currency', 'amount', 'recordCount'],
  'finance-adjustments': ['currency', 'amount', 'recordCount'],
  'payment-exception-queue': ['currency', 'status', 'amount', 'exceptionCount'],
  'reconciliation-status': ['currency', 'sourceType', 'status', 'sourceAmount', 'matchedAmount', 'sourceCount'],
};
const NUMERIC_COLUMNS = new Set(['amount', 'bookingCount', 'recordCount', 'exceptionCount', 'sourceAmount', 'matchedAmount', 'sourceCount']);

export function parseFinanceExportFilters(value: unknown): { from?: string; to?: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('FINANCE_EXPORT_FILTER_SNAPSHOT_INVALID');
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => key !== 'from' && key !== 'to')) throw new Error('FINANCE_EXPORT_FILTER_SNAPSHOT_INVALID');
  for (const key of Object.keys(row)) {
    const item = row[key];
    if (item !== null && (typeof item !== 'string' || item.length > 64)) throw new Error('FINANCE_EXPORT_FILTER_SNAPSHOT_INVALID');
  }
  return {
    ...(typeof row.from === 'string' ? { from: row.from } : {}),
    ...(typeof row.to === 'string' ? { to: row.to } : {}),
  };
}

function csvValue(value: unknown, column: string): string {
  if (value === null || value === undefined) return '';
  let raw: string;
  if (typeof value === 'string') raw = value;
  else if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') raw = String(value);
  else if (value instanceof Date) raw = value.toISOString();
  else raw = JSON.stringify(value) ?? '';
  if (NUMERIC_COLUMNS.has(column) && raw !== '' && !/^-?\d+(?:\.\d+)?$/.test(raw)) {
    throw new Error('FINANCE_EXPORT_NUMERIC_VALUE_INVALID');
  }
  if (!NUMERIC_COLUMNS.has(column) && /^[\u0000-\u0020]*[=+\-@\t\r]/.test(raw)) raw = "'" + raw;
  return '"' + raw.replaceAll('"', '""') + '"';
}

export function normalizeFinanceExportCurrencyScope(rows: ReportRow[]): string[] {
  const currencies = new Set<string>();
  for (const row of rows) {
    if (typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency)) {
      throw new Error('FINANCE_EXPORT_CURRENCY_SCOPE_INVALID');
    }
    currencies.add(row.currency);
    if (currencies.size > 20) throw new Error('FINANCE_EXPORT_CURRENCY_SCOPE_INVALID');
  }
  return [...currencies].sort();
}

export function buildFinanceExportCsv(reportKey: FinanceReportKey, rows: ReportRow[]): Buffer {
  const columns = COLUMNS[reportKey];
  const lines = [
    columns.map(column => csvValue(column, 'header')).join(','),
    ...rows.map(row => columns.map(column => csvValue(row[column], column)).join(',')),
  ];
  return Buffer.from('\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
}

@Injectable()
export class FinanceReportExportWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FinanceReportExportWorker.name);
  private readonly workerId = 'finance-export:' + randomUUID();
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private paused = false;

  constructor(
    private readonly databases: FinanceExportDatabaseConnections,
    private readonly reports: FinanceReportService,
    private readonly storage: FinanceExportArtifactStorage,
  ) {}

  private installationId(): string {
    const value = process.env.FINANCE_EXPORT_INSTALLATION_ID?.trim();
    if (!value || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
      throw new Error('FINANCE_EXPORT_INSTALLATION_ID_INVALID');
    }
    return value;
  }

  async onModuleInit(): Promise<void> {
    if (!this.databases.isConfigured) return;
    if (await isRuntimeMaintenanceActive()) {
      this.paused = true;
      return;
    }
    if (!this.databases.isConnected) throw new Error('FINANCE_EXPORT_DATABASE_CONNECTIONS_UNAVAILABLE');
    this.installationId();
    await this.storage.assertReady();
    this.startPolling();
    void this.processBatch().catch(() => this.logger.error('Finance export worker initial batch failed'));
  }

  private startPolling(): void {
    if (this.timer || this.paused || !this.databases.isConnected) return;
    this.timer = setInterval(() => {
      void this.processBatch().catch(() => this.logger.error('Finance export worker batch failed'));
    }, POLL_INTERVAL_MS);
    this.timer.unref();
  }

  async pauseForMaintenance(): Promise<void> {
    this.paused = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const deadline = Date.now() + DRAIN_TIMEOUT_MS;
    while (this.running && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    if (this.running) throw new Error('FINANCE_EXPORT_WORKER_DRAIN_TIMEOUT');
  }

  async resumeAfterMaintenance(): Promise<void> {
    if (!this.databases.isConfigured) return;
    if (await isRuntimeMaintenanceActive()) throw new Error('FINANCE_EXPORT_MAINTENANCE_STILL_ACTIVE');
    if (!this.databases.isConnected) throw new Error('FINANCE_EXPORT_DATABASE_CONNECTIONS_UNAVAILABLE');
    this.installationId();
    await this.storage.assertReady();
    this.paused = false;
    this.startPolling();
    void this.processBatch().catch(() => this.logger.error('Finance export worker resume batch failed'));
  }

  async onModuleDestroy(): Promise<void> { await this.pauseForMaintenance(); }

  async processBatch(): Promise<void> {
    if (this.paused || this.running || !this.databases.isConnected) return;
    if (await isRuntimeMaintenanceActive() || this.paused || this.running || !this.databases.isConnected) return;
    this.running = true;
    try {
      const jobs = await this.databases.queue.$queryRawUnsafe<ClaimedJob[]>(
        'SELECT * FROM claim_finance_report_export_job($1::varchar, $2::integer)', this.workerId, LEASE_SECONDS,
      );
      if (jobs[0]) await this.processClaimedJob(jobs[0]);
    } finally {
      this.running = false;
    }
  }

  private async processClaimedJob(job: ClaimedJob): Promise<void> {
    const installationId = this.installationId();

    let leaseLost = false;
    let heartbeatRunning = false;
    let heartbeatPromise: Promise<void> | undefined;
    let artifactKey: string | undefined;
    const renew = async (): Promise<void> => {
      if (heartbeatRunning || leaseLost) return;
      heartbeatRunning = true;
      heartbeatPromise = (async () => {
        try {
          const result = await this.databases.queue.$queryRawUnsafe<Array<{ renewed: boolean }>>(
            'SELECT renew_finance_report_export_job_lease($1::uuid,$2::varchar,$3::uuid,$4::integer) AS renewed',
            job.id, this.workerId, job.lease_token, LEASE_SECONDS,
          );
          if (result[0]?.renewed !== true) leaseLost = true;
        } catch {
          leaseLost = true;
        } finally {
          heartbeatRunning = false;
        }
      })();
      await heartbeatPromise;
    };
    const heartbeat = setInterval(() => { void renew(); }, HEARTBEAT_INTERVAL_MS);
    heartbeat.unref();

    try {
      const reportKey = job.report_key as FinanceReportKey;
      if (!Object.hasOwn(COLUMNS, reportKey)) throw new Error('FINANCE_EXPORT_REPORT_KEY_INVALID');
      const report = await this.reports.getReportFromReader(reportKey, parseFinanceExportFilters(job.normalized_filters), this.databases.reader);
      if (!Array.isArray(report.rows) || report.rows.length > MAX_ROWS) throw new Error('FINANCE_EXPORT_ROW_LIMIT_EXCEEDED');
      if (leaseLost) throw new Error('FINANCE_EXPORT_LEASE_LOST');
      const rows = report.rows as ReportRow[];
      const currencies = normalizeFinanceExportCurrencyScope(rows);
      const plaintext = buildFinanceExportCsv(reportKey, rows);
      const stored = await this.storage.store({ installationId, jobId: job.id, reportKey, plaintext });
      artifactKey = stored.storageKey;
      if (leaseLost) throw new Error('FINANCE_EXPORT_LEASE_LOST');

      const completed = await this.databases.queue.$queryRawUnsafe<Array<{ completed: boolean }>>(
        'SELECT complete_finance_report_export_job($1::uuid,$2::varchar,$3::uuid,$4::timestamptz,$5::bigint,$6::varchar,$7::varchar,$8::jsonb) AS completed',
        job.id, this.workerId, job.lease_token, report.dataAsOf, rows.length,
        stored.storageKey, stored.checksumSha256, JSON.stringify(currencies),
      );
      if (completed[0]?.completed !== true) {
        await this.storage.delete(stored.storageKey);
        artifactKey = undefined;
        leaseLost = true;
      } else {
        artifactKey = undefined;
      }
    } catch (error) {
      const code = error instanceof Error && /^FINANCE_EXPORT_[A-Z0-9_]{1,100}$/.test(error.message)
        ? error.message : 'FINANCE_EXPORT_PROCESSING_FAILED';
      if (artifactKey) await this.storage.delete(artifactKey).catch(() => undefined);
      if (!leaseLost && code !== 'FINANCE_EXPORT_LEASE_LOST') await this.failJob(job, code);
    } finally {
      clearInterval(heartbeat);
      if (heartbeatPromise) await heartbeatPromise;
    }
  }

  private async failJob(job: ClaimedJob, failureCode: string): Promise<void> {
    const delay = job.attempt_count <= 1 ? 30 : 120;
    try {
      await this.databases.queue.$queryRawUnsafe<Array<{ failed: boolean }>>(
        'SELECT fail_finance_report_export_job($1::uuid,$2::varchar,$3::uuid,$4::varchar,$5::integer) AS failed',
        job.id, this.workerId, job.lease_token, failureCode, delay,
      );
    } catch {
      this.logger.error('Finance export job failure could not be recorded');
    }
  }
}
