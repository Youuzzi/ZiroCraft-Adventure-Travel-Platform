import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../../common/request-context.js';
import { AuditService } from '../../identity-access/audit/audit.service.js';
import type { CreateExpenseCategoryDto, UpdateExpenseCategoryDto } from './expense-category.dto.js';

export interface ExpenseCategoryRow {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
  response_snapshot: ExpenseCategoryRow | null;
}

function digest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}

function normalizeName(value: string): string {
  const name = value.trim();
  if (name.length < 2 || name.length > 160)
    throw new BadRequestException({ code: 'INVALID_EXPENSE_CATEGORY_NAME' });
  return name;
}

function normalizeCode(value: string): string {
  const code = value.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{1,63}$/.test(code)) {
    throw new BadRequestException({ code: 'INVALID_EXPENSE_CATEGORY_CODE' });
  }
  return code;
}

const categorySelect = `id, code, name, is_active AS "isActive",
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt",
  to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "updatedAt"`;

@Injectable()
export class ExpenseCategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<ExpenseCategoryRow[]> {
    return this.prisma.$queryRawUnsafe<ExpenseCategoryRow[]>(
      `SELECT ${categorySelect} FROM expense_categories
       ORDER BY is_active DESC, name ASC, id ASC`,
    );
  }

  async create(
    body: CreateExpenseCategoryDto,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<ExpenseCategoryRow> {
    const code = normalizeCode(body.code);
    const name = normalizeName(body.name);
    this.assertIdempotencyKey(key);
    const requestHash = digest({ code, name });
    const scope = `finance.expense_category.create:${actor}`;
    const id = randomUUID();

    return this.prisma.$transaction(async (tx) => {
      const replay = await this.findIdempotency(tx, scope, key, requestHash);
      if (replay) return replay;

      const insertedKey = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid)
         ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
        randomUUID(),
        scope,
        key.trim(),
        requestHash,
        id,
      );
      if (!insertedKey[0]) {
        const raced = await this.findIdempotency(tx, scope, key, requestHash);
        if (raced) return raced;
        throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
      }

      await this.setAuditContext(tx, ctx);
      const rows = await tx.$queryRawUnsafe<ExpenseCategoryRow[]>(
        `INSERT INTO expense_categories (id, code, name, is_active)
         VALUES ($1::uuid, $2, $3, true)
         ON CONFLICT (code) DO NOTHING
         RETURNING ${categorySelect}`,
        id,
        code,
        name,
      );
      if (!rows[0]) throw new ConflictException({ code: 'EXPENSE_CATEGORY_CODE_ALREADY_EXISTS' });
      await this.saveSnapshot(tx, scope, key, rows[0]);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'FINANCE_EXPENSE_CATEGORY_CREATED',
        entityType: 'EXPENSE_CATEGORY',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Created an expense category',
        afterData: { code, name, isActive: true },
      });
      return rows[0];
    });
  }

  async update(
    id: string,
    body: UpdateExpenseCategoryDto,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<ExpenseCategoryRow> {
    const name = normalizeName(body.name);
    if (!Number.isFinite(new Date(body.expectedUpdatedAt).getTime())) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_CATEGORY_VERSION' });
    }
    this.assertIdempotencyKey(key);
    const requestHash = digest({
      id,
      name,
      isActive: body.isActive,
      expectedUpdatedAt: body.expectedUpdatedAt,
    });
    const scope = `finance.expense_category.update:${actor}`;

    return this.prisma.$transaction(async (tx) => {
      const replay = await this.findIdempotency(tx, scope, key, requestHash);
      if (replay) return replay;

      const insertedKey = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid)
         ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
        randomUUID(),
        scope,
        key.trim(),
        requestHash,
        id,
      );
      if (!insertedKey[0]) {
        const raced = await this.findIdempotency(tx, scope, key, requestHash);
        if (raced) return raced;
        throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
      }

      const current = await tx.$queryRawUnsafe<ExpenseCategoryRow[]>(
        `SELECT ${categorySelect} FROM expense_categories WHERE id = $1::uuid FOR UPDATE`,
        id,
      );
      if (!current[0]) throw new NotFoundException({ code: 'EXPENSE_CATEGORY_NOT_FOUND' });
      const version = await tx.$queryRawUnsafe<Array<{ matches: boolean }>>(
        'SELECT updated_at = $2::timestamptz AS matches FROM expense_categories WHERE id = $1::uuid',
        id,
        body.expectedUpdatedAt,
      );
      if (!version[0]?.matches)
        throw new ConflictException({ code: 'EXPENSE_CATEGORY_STALE_VERSION' });

      await this.setAuditContext(tx, ctx);
      const updated = await tx.$queryRawUnsafe<ExpenseCategoryRow[]>(
        `UPDATE expense_categories
         SET name = $2, is_active = $3, updated_at = clock_timestamp()
         WHERE id = $1::uuid
         RETURNING ${categorySelect}`,
        id,
        name,
        body.isActive,
      );
      if (!updated[0]) throw new ConflictException({ code: 'EXPENSE_CATEGORY_UPDATE_FAILED' });
      await this.saveSnapshot(tx, scope, key, updated[0]);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'FINANCE_EXPENSE_CATEGORY_UPDATED',
        entityType: 'EXPENSE_CATEGORY',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: body.isActive ? 'Updated an expense category' : 'Deactivated an expense category',
        beforeData: { name: current[0].name, isActive: current[0].isActive },
        afterData: { name, isActive: body.isActive },
      });
      return updated[0];
    });
  }

  private assertIdempotencyKey(key: string | undefined): asserts key is string {
    if (!key?.trim() || key.trim().length > 200) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
  }

  private async findIdempotency(
    tx: Pick<PrismaService, '$queryRawUnsafe'>,
    scope: string,
    key: string,
    requestHash: string,
  ): Promise<ExpenseCategoryRow | null> {
    const rows = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT request_hash, response_reference, response_snapshot FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope,
      key.trim(),
    );
    if (!rows[0]) return null;
    if (rows[0].request_hash !== requestHash) {
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
    }
    if (!rows[0].response_snapshot) {
      throw new ConflictException({ code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' });
    }
    return rows[0].response_snapshot;
  }

  private async saveSnapshot(
    tx: Pick<PrismaService, '$executeRawUnsafe'>,
    scope: string,
    key: string,
    result: ExpenseCategoryRow,
  ): Promise<void> {
    await tx.$executeRawUnsafe(
      'UPDATE idempotency_records SET response_snapshot = $3::jsonb WHERE scope = $1 AND idempotency_key = $2',
      scope,
      key.trim(),
      JSON.stringify(result),
    );
  }

  private async setAuditContext(
    tx: Pick<PrismaService, '$queryRawUnsafe'>,
    ctx: AuditRequestContext,
  ): Promise<void> {
    await tx.$queryRawUnsafe(
      `SELECT set_config('app.request_id', $1, true),
              set_config('app.source_ip', $2, true),
              set_config('app.user_agent', $3, true)`,
      ctx.requestId,
      ctx.sourceIp ?? '',
      ctx.userAgent ?? '',
    );
  }
}
