import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { CreateExpenseDto } from './create-expense.dto.js';

interface IdempotencyRow { request_hash: string; response_reference: string; }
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

function amountToCents(value: string): bigint {
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(value)) {
    throw new BadRequestException({ code: 'INVALID_EXPENSE_AMOUNT' });
  }
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'));
}

@Injectable()
export class ExpenseCreateService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async create(body: CreateExpenseDto, key: string | undefined, actor: string, ctx: AuditRequestContext) {
    const description = body.description == null ? null : body.description.trim();
    const currency = body.currency.trim().toUpperCase();
    const amountCents = amountToCents(body.amount);
    const occurredAt = new Date(body.occurredAt);
    if (amountCents <= 0n) throw new BadRequestException({ code: 'INVALID_EXPENSE_AMOUNT' });
    if (!Number.isFinite(occurredAt.getTime())) throw new BadRequestException({ code: 'INVALID_EXPENSE_DATE' });
    if (description !== null && (description.length < 3 || description.length > 1000)) throw new BadRequestException({ code: 'INVALID_EXPENSE_DESCRIPTION' });
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException({ code: 'INVALID_EXPENSE_CURRENCY' });
    if (!key?.trim() || key.trim().length > 200) throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });

    const normalized = { expenseCategoryId: body.expenseCategoryId, amount: body.amount, currency, occurredAt: occurredAt.toISOString(), description };
    const requestHash = createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
    const scope = `finance.expense.create:${actor}`;

    return this.prisma.$transaction(async tx => {
      const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope, key.trim(),
      );
      if (existing[0]) {
        if (existing[0].request_hash !== requestHash) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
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
        idemId, scope, key.trim(), requestHash, id,
      );
      if (!inserted[0]) {
        const raced = await tx.$queryRawUnsafe<IdempotencyRow[]>(
          'SELECT request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          scope, key.trim(),
        );
        if (!raced[0] || raced[0].request_hash !== requestHash) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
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
        ctx.requestId, ctx.sourceIp ?? '', ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO expenses (id, expense_category_id, amount, currency, occurred_at, description, status, created_by_user_id)
         VALUES ($1::uuid, $2::uuid, $3::numeric, $4, $5::timestamptz, $6, 'RECORDED', $7::uuid)`,
        id, body.expenseCategoryId, `${amountCents / 100n}.${(amountCents % 100n).toString().padStart(2, '0')}`,
        currency, occurredAt.toISOString(), description, actor,
      );
      const result = await this.readResult(tx, id);
      if (!result) throw new ConflictException({ code: 'EXPENSE_CREATE_RESULT_MISSING' });
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'FINANCE_EXPENSE_CREATED',
        entityType: 'EXPENSE', entityId: id, outcome: 'SUCCESS', requestId: ctx.requestId,
        sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        reason: 'Recorded an operational expense',
        metadata: { expenseCategoryId: body.expenseCategoryId, amount: result.amount, currency, occurredAt: occurredAt.toISOString() },
      });
      return result;
    });
  }

  private async readResult(tx: Pick<PrismaService, '$queryRawUnsafe'>, id: string): Promise<ExpenseResult | null> {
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
