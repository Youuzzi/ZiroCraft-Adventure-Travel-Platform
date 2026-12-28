import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { CreateExpenseDto } from './expense.dto.js';

interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
}
interface ExpenseVoidIdempotencyRow {
  id: string;
  request_hash: string;
  response_reference: string;
}
export interface ExpenseResult {
  id: string;
  expenseCategoryId: string;
  categoryName: string;
  amount: string;
  currency: string;
  occurredAt: Date;
  description: string | null;
  status: string;
  createdAt: Date;
}
export interface ExpenseRow {
  id: string;
  status: string;
  amount: string;
  currency: string;
  occurred_at: Date;
  void_reason: string | null;
  voided_at: Date | null;
  voided_by_user_id: string | null;
  void_provenance_status: string;
}
function amountToCents(value: string): bigint {
  if (!/^[1-9]\d{0,11}$/.test(value))
    throw new BadRequestException({ code: 'INVALID_EXPENSE_AMOUNT' });
  return BigInt(value) * 100n;
}
function expenseVoidDigest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}
@Injectable()
export class ExpenseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    body: CreateExpenseDto,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const description = body.description == null ? null : body.description.trim();
    const currency = 'IDR';
    const amountCents = amountToCents(body.amount);
    const occurredAt = new Date(body.occurredAt);
    if (amountCents <= 0n) throw new BadRequestException({ code: 'INVALID_EXPENSE_AMOUNT' });
    if (!Number.isFinite(occurredAt.getTime()))
      throw new BadRequestException({ code: 'INVALID_EXPENSE_DATE' });
    if (description !== null && (description.length < 3 || description.length > 1000))
      throw new BadRequestException({ code: 'INVALID_EXPENSE_DESCRIPTION' });
    if (currency !== 'IDR') throw new BadRequestException({ code: 'INVALID_EXPENSE_CURRENCY' });
    if (!key?.trim() || key.trim().length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });

    const normalized = {
      expenseCategoryId: body.expenseCategoryId,
      amount: body.amount,
      currency,
      occurredAt: occurredAt.toISOString(),
      description,
    };
    const requestHash = createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
    const scope = `finance.expense.create:${actor}`;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope,
        key.trim(),
      );
      if (existing[0]) {
        if (existing[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        const replay = await this.readResult(tx, existing[0].response_reference);
        if (!replay) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay;
      }

      const id = randomUUID();
      const idemId = randomUUID();
      const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid)
         ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
        idemId,
        scope,
        key.trim(),
        requestHash,
        id,
      );
      if (!inserted[0]) {
        const raced = await tx.$queryRawUnsafe<IdempotencyRow[]>(
          'SELECT request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          scope,
          key.trim(),
        );
        if (!raced[0] || raced[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        const replay = await this.readResult(tx, raced[0].response_reference);
        if (!replay) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay;
      }

      const category = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM expense_categories WHERE id = $1::uuid AND is_active = true FOR SHARE',
        body.expenseCategoryId,
      );
      if (!category[0]) throw new NotFoundException({ code: 'ACTIVE_EXPENSE_CATEGORY_NOT_FOUND' });

      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId,
        ctx.sourceIp ?? '',
        ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO expenses (id, expense_category_id, amount, currency, occurred_at, description, status, created_by_user_id)
         VALUES ($1::uuid, $2::uuid, $3::numeric, $4, $5::timestamptz, $6, 'RECORDED', $7::uuid)`,
        id,
        body.expenseCategoryId,
        `${amountCents / 100n}.${(amountCents % 100n).toString().padStart(2, '0')}`,
        currency,
        occurredAt.toISOString(),
        description,
        actor,
      );
      const result = await this.readResult(tx, id);
      if (!result) throw new ConflictException({ code: 'EXPENSE_CREATE_RESULT_MISSING' });
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'FINANCE_EXPENSE_CREATED',
        entityType: 'EXPENSE',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Recorded an operational expense',
        metadata: {
          expenseCategoryId: body.expenseCategoryId,
          amount: result.amount,
          currency,
          occurredAt: occurredAt.toISOString(),
        },
      });
      return result;
    });
  }

  async list(filters: {
    categoryId?: string;
    status?: string;
    from?: string;
    to?: string;
    limit?: string;
    offset?: string;
  }) {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (filters.categoryId !== undefined && !uuidPattern.test(filters.categoryId)) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_CATEGORY_FILTER' });
    }
    const status = filters.status?.trim().toUpperCase() ?? null;
    if (status !== null && !['RECORDED', 'VOIDED'].includes(status)) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_STATUS_FILTER' });
    }
    const from = filters.from === undefined ? null : new Date(filters.from);
    const to = filters.to === undefined ? null : new Date(filters.to);
    if (
      (from && !Number.isFinite(from.getTime())) ||
      (to && !Number.isFinite(to.getTime())) ||
      (from && to && from.getTime() > to.getTime())
    ) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_DATE_RANGE' });
    }
    const limit = filters.limit === undefined ? 50 : Number(filters.limit);
    const offset = filters.offset === undefined ? 0 : Number(filters.offset);
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    ) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_PAGINATION' });
    }
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        expenseCategoryId: string;
        categoryName: string;
        amount: string;
        currency: string;
        occurredAt: Date;
        description: string | null;
        status: string;
        hasAttachment: boolean;
        voidReason: string | null;
        voidedAt: Date | null;
      }>
    >(
      'SELECT expense.id, expense.expense_category_id AS "expenseCategoryId", category.name AS "categoryName", ' +
        'expense.amount::text AS amount, expense.currency, expense.occurred_at AS "occurredAt", expense.description, ' +
        'expense.status, (expense.attachment_media_asset_id IS NOT NULL) AS "hasAttachment", ' +
        'expense.void_reason AS "voidReason", expense.voided_at AS "voidedAt" ' +
        'FROM expenses expense INNER JOIN expense_categories category ON category.id = expense.expense_category_id ' +
        'WHERE ($1::uuid IS NULL OR expense.expense_category_id = $1::uuid) ' +
        'AND ($2::text IS NULL OR expense.status = $2) ' +
        'AND ($3::timestamptz IS NULL OR expense.occurred_at >= $3::timestamptz) ' +
        'AND ($4::timestamptz IS NULL OR expense.occurred_at <= $4::timestamptz) ' +
        'ORDER BY expense.occurred_at DESC, expense.id LIMIT $5 OFFSET $6',
      filters.categoryId ?? null,
      status,
      from,
      to,
      limit,
      offset,
    );
    return { data: rows, meta: { limit, offset } };
  }

  async voidExpense(
    expenseId: string,
    reason: string,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 8 || normalizedReason.length > 240) {
      throw new BadRequestException({ code: 'INVALID_VOID_REASON' });
    }
    if (!key?.trim() || key.trim().length > 200) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
    const scope = `finance.expense.void:${actor}`;
    const requestHash = expenseVoidDigest({ expenseId, reason: normalizedReason });

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRawUnsafe<ExpenseVoidIdempotencyRow[]>(
        'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope,
        key.trim(),
      );
      if (existing[0]) {
        if (existing[0].request_hash !== requestHash) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        }
        const replay = await tx.$queryRawUnsafe<ExpenseRow[]>(
          'SELECT id, status, amount::text, currency, occurred_at, void_reason, voided_at, voided_by_user_id, void_provenance_status FROM expenses WHERE id = $1::uuid',
          existing[0].response_reference,
        );
        if (!replay[0]) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay[0];
      }

      const idempotencyId = randomUUID();
      const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
         VALUES ($1::uuid, $2, $3, $4, $5::uuid)
         ON CONFLICT (scope, idempotency_key) DO NOTHING
         RETURNING id`,
        idempotencyId,
        scope,
        key.trim(),
        requestHash,
        expenseId,
      );
      if (!inserted[0]) {
        const raced = await tx.$queryRawUnsafe<ExpenseVoidIdempotencyRow[]>(
          'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          scope,
          key.trim(),
        );
        if (!raced[0] || raced[0].request_hash !== requestHash) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        }
        const replay = await tx.$queryRawUnsafe<ExpenseRow[]>(
          'SELECT id, status, amount::text, currency, occurred_at, void_reason, voided_at, voided_by_user_id, void_provenance_status FROM expenses WHERE id = $1::uuid',
          raced[0].response_reference,
        );
        if (!replay[0]) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay[0];
      }

      const locked = await tx.$queryRawUnsafe<ExpenseRow[]>(
        'SELECT id, status, amount::text, currency, occurred_at, void_reason, voided_at, voided_by_user_id, void_provenance_status FROM expenses WHERE id = $1::uuid FOR UPDATE',
        expenseId,
      );
      if (!locked[0]) throw new NotFoundException({ code: 'EXPENSE_NOT_FOUND' });
      if (locked[0].status !== 'RECORDED')
        throw new ConflictException({ code: 'EXPENSE_NOT_VOIDABLE' });

      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId,
        ctx.sourceIp ?? '',
        ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `UPDATE expenses
         SET status = 'VOIDED', void_reason = $2, voided_at = NOW(),
             voided_by_user_id = $3::uuid, void_provenance_status = 'COMPLETE',
             updated_at = NOW()
         WHERE id = $1::uuid`,
        expenseId,
        normalizedReason,
        actor,
      );
      const result = await tx.$queryRawUnsafe<ExpenseRow[]>(
        'SELECT id, status, amount::text, currency, occurred_at, void_reason, voided_at, voided_by_user_id, void_provenance_status FROM expenses WHERE id = $1::uuid',
        expenseId,
      );
      if (!result[0]) throw new ConflictException({ code: 'EXPENSE_VOID_RESULT_MISSING' });
      return result[0];
    });
  }

  private async readResult(
    tx: Pick<PrismaService, '$queryRawUnsafe'>,
    id: string,
  ): Promise<ExpenseResult | null> {
    const rows = await tx.$queryRawUnsafe<ExpenseResult[]>(
      `SELECT expense.id, expense.expense_category_id AS "expenseCategoryId",
              category.name AS "categoryName", expense.amount::text AS amount,
              expense.currency, expense.occurred_at AS "occurredAt", expense.description,
              expense.status, expense.created_at AS "createdAt"
       FROM expenses expense
       INNER JOIN expense_categories category ON category.id = expense.expense_category_id
       WHERE expense.id = $1::uuid`,
      id,
    );
    return rows[0] ?? null;
  }
}
