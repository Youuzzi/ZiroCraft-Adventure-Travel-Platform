import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { FinanceExportArtifactStorage } from './finance-export-artifact-storage.service.js';
import { FinanceExportDatabaseConnections } from './finance-export-database-connections.service.js';
import { FinanceReportService } from './finance-report.service.js';
import {
  FINANCE_REPORT_EXPORT_KEYS,
  type CreateFinanceReportExportDto,
} from './create-report-export.dto.js';

interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
}
interface ExportJobRow {
  id: string;
  reportKey: string;
  status: string;
  normalizedFilters: { from?: string; to?: string };
  rowCount: string | null;
  dataAsOf: Date | null;
  createdAt: Date;
  completedAt: Date | null;
  expiresAt: Date | null;
  failureCode: string | null;
  storageKey?: string | null;
  checksum?: string | null;
  expired?: boolean;
}
export interface FinanceReportExportSummary {
  id: string;
  reportKey: string;
  status: string;
  filters: { from?: string; to?: string };
  rowCount: number | null;
  dataAsOf: Date | null;
  createdAt: Date;
  completedAt: Date | null;
  expiresAt: Date | null;
  failureCode: string | null;
}
function installationId(): string {
  const value = process.env.FINANCE_EXPORT_INSTALLATION_ID?.trim();
  if (!value || !/^[a-zA-Z0-9_-]{1,80}$/.test(value))
    throw new ServiceUnavailableException({ code: 'FINANCE_EXPORT_INSTALLATION_ID_INVALID' });
  return value;
}
function toSummary(row: ExportJobRow): FinanceReportExportSummary {
  return {
    id: row.id,
    reportKey: row.reportKey,
    status: row.status,
    filters: row.normalizedFilters,
    rowCount: row.rowCount === null ? null : Number(row.rowCount),
    dataAsOf: row.dataAsOf,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
    expiresAt: row.expiresAt,
    failureCode: row.failureCode,
  };
}

@Injectable()
export class FinanceReportExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: FinanceReportService,
    private readonly storage: FinanceExportArtifactStorage,
    private readonly audit: AuditService,
    private readonly databases: FinanceExportDatabaseConnections,
  ) {}

  async create(
    body: CreateFinanceReportExportDto & { reportKey: (typeof FINANCE_REPORT_EXPORT_KEYS)[number] },
    idempotencyKey: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<FinanceReportExportSummary> {
    const key = idempotencyKey?.trim();
    if (!key || key.length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    const reason = body.reason.trim();
    if (reason.length < 8 || reason.length > 500)
      throw new BadRequestException({ code: 'FINANCE_EXPORT_REASON_INVALID' });
    if (!this.databases.isConfigured || !this.databases.isConnected) {
      throw new ServiceUnavailableException({ code: 'FINANCE_EXPORT_WORKER_UNAVAILABLE' });
    }
    const report = await this.reports.getReport(body.reportKey, {
      ...(body.from !== undefined ? { from: body.from } : {}),
      ...(body.to !== undefined ? { to: body.to } : {}),
    });
    const normalizedFilters = {
      ...(report.dateFilters.from ? { from: report.dateFilters.from } : {}),
      ...(report.dateFilters.to ? { to: report.dateFilters.to } : {}),
    };
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          reportKey: body.reportKey,
          normalizedFilters,
          outputFormat: 'CSV',
          reason,
        }),
      )
      .digest('hex');
    const scope = 'finance.report.export.create:' + actor;
    const jobId = randomUUID(),
      idempotencyId = randomUUID();

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2 FOR UPDATE',
        scope,
        key,
      );
      if (existing[0]) {
        if (existing[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        const replay = await this.readSummary(tx, existing[0].response_reference, actor);
        if (!replay) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay;
      }
      const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records (id,scope,idempotency_key,request_hash,response_reference)
         VALUES ($1::uuid,$2,$3,$4,$5::uuid) ON CONFLICT (scope,idempotency_key) DO NOTHING RETURNING id`,
        idempotencyId,
        scope,
        key,
        requestHash,
        jobId,
      );
      if (!inserted[0]) {
        const raced = await tx.$queryRawUnsafe<IdempotencyRow[]>(
          'SELECT request_hash, response_reference FROM idempotency_records WHERE scope=$1 AND idempotency_key=$2 FOR UPDATE',
          scope,
          key,
        );
        if (!raced[0] || raced[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        const replay = await this.readSummary(tx, raced[0].response_reference, actor);
        if (!replay) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay;
      }
      await tx.$executeRawUnsafe(
        `INSERT INTO finance_report_export_jobs (
          id,report_key,requested_by_user_id,tenant_scope_snapshot,resource_scope_snapshot,
          normalized_filters,currency_scope,date_basis_snapshot,metric_definition_version,
          output_format,status,idempotency_record_id
        ) VALUES ($1::uuid,$2,$3::uuid,$4::jsonb,$5::jsonb,$6::jsonb,'[]'::jsonb,$7::jsonb,'FINANCE_METRICS_V1','CSV','QUEUED',$8::uuid)`,
        jobId,
        body.reportKey,
        actor,
        JSON.stringify({ installationId: installationId() }),
        JSON.stringify({ permission: 'finance.report.export', requesterUserId: actor }),
        JSON.stringify(normalizedFilters),
        JSON.stringify({ metricDateBase: report.metricDateBase }),
        idempotencyId,
      );
      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id',$1,true),set_config('app.source_ip',$2,true),set_config('app.user_agent',$3,true)`,
        ctx.requestId,
        ctx.sourceIp ?? '',
        ctx.userAgent ?? '',
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'FINANCE_REPORT_EXPORT_REQUESTED',
        entityType: 'FINANCE_REPORT_EXPORT_JOB',
        entityId: jobId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: { reportKey: body.reportKey, filters: normalizedFilters, outputFormat: 'CSV' },
      });
      const created = await this.readSummary(tx, jobId, actor);
      if (!created)
        throw new ConflictException({ code: 'FINANCE_EXPORT_JOB_CREATE_RESULT_MISSING' });
      return created;
    });
  }

  async getStatus(id: string, actor: string): Promise<FinanceReportExportSummary> {
    const row = await this.readSummary(this.prisma, id, actor);
    if (!row) throw new NotFoundException({ code: 'FINANCE_EXPORT_JOB_NOT_FOUND' });
    return row;
  }

  async getDownload(
    id: string,
    actor: string,
    rawReason: string | undefined,
    ctx: AuditRequestContext,
  ): Promise<{ content: Buffer; filename: string }> {
    const reason = rawReason?.trim() ?? '';
    if (reason.length < 8 || reason.length > 500)
      throw new BadRequestException({ code: 'FINANCE_EXPORT_REASON_INVALID' });
    const rows = await this.prisma.$queryRawUnsafe<ExportJobRow[]>(
      `SELECT id,report_key AS "reportKey",status,normalized_filters AS "normalizedFilters",
        row_count::text AS "rowCount",data_as_of AS "dataAsOf",created_at AS "createdAt",
        completed_at AS "completedAt",expires_at AS "expiresAt",expires_at <= clock_timestamp() AS expired,
        failure_code AS "failureCode",storage_key AS "storageKey",checksum
       FROM finance_report_export_jobs
       WHERE id=$1::uuid AND requested_by_user_id=$2::uuid`,
      id,
      actor,
    );
    const job = rows[0];
    if (!job) throw new NotFoundException({ code: 'FINANCE_EXPORT_JOB_NOT_FOUND' });
    if (job.status === 'EXPIRED') throw new GoneException({ code: 'FINANCE_EXPORT_EXPIRED' });
    if (job.status !== 'SUCCEEDED' || !job.storageKey || !job.checksum) {
      throw new ConflictException({ code: 'FINANCE_EXPORT_NOT_READY' });
    }
    if (job.expired === true || !job.expiresAt)
      throw new GoneException({ code: 'FINANCE_EXPORT_EXPIRED' });
    const content = await this.storage.read({
      installationId: installationId(),
      jobId: job.id,
      reportKey: job.reportKey,
      storageKey: job.storageKey,
      checksumSha256: job.checksum,
    });
    await this.prisma.$transaction(async (tx) => {
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'FINANCE_REPORT_DOWNLOADED',
        entityType: 'FINANCE_REPORT_EXPORT_JOB',
        entityId: job.id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: { reportKey: job.reportKey, outputFormat: 'CSV' },
      });
    });
    return { content, filename: 'nun-finance-' + job.reportKey + '-' + job.id + '.csv' };
  }

  private async readSummary(
    database: Pick<PrismaService, '$queryRawUnsafe'>,
    id: string,
    actor: string,
  ) {
    const rows = await database.$queryRawUnsafe<ExportJobRow[]>(
      `SELECT id,report_key AS "reportKey",status,normalized_filters AS "normalizedFilters",
        row_count::text AS "rowCount",data_as_of AS "dataAsOf",created_at AS "createdAt",
        completed_at AS "completedAt",expires_at AS "expiresAt",failure_code AS "failureCode"
       FROM finance_report_export_jobs WHERE id=$1::uuid AND requested_by_user_id=$2::uuid`,
      id,
      actor,
    );
    return rows[0] ? toSummary(rows[0]) : null;
  }
}
