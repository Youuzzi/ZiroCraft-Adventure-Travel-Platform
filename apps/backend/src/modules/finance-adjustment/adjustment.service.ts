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
import {
  FINANCE_ADJUSTMENT_REFERENCE_TYPES,
  type CreateFinanceAdjustmentDto,
} from './create.dto.js';

export interface AdjustmentRow {
  id: string;
  reference_type: string;
  reference_id: string;
  amount: string;
  currency: string;
  reason: string;
  reversal_of_adjustment_id: string | null;
  idempotency_record_id: string | null;
  created_at: Date;
}

interface IdempotencyRow {
  request_hash: string;
  response_reference: string;
}
type QueryExecutor = Pick<PrismaService, '$queryRawUnsafe'>;
const referenceTables: Record<(typeof FINANCE_ADJUSTMENT_REFERENCE_TYPES)[number], string> = {
  BOOKING: 'bookings',
  PAYMENT_TRANSACTION: 'payment_transactions',
  REFUND: 'refunds',
  REFUND_PAYOUT: 'refund_payouts',
  EXPENSE: 'expenses',
  PAYMENT_EXCEPTION: 'payment_exceptions',
  RECONCILIATION_RECORD: 'reconciliation_records',
};

function digest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}
function cents(value: string): bigint {
  const m = /^(-?)(\d{1,12})(?:\.00)?$/.exec(value.trim());
  if (!m) throw new BadRequestException({ code: 'INVALID_ADJUSTMENT_AMOUNT' });
  const n = BigInt(m[2] ?? '0') * 100n;
  return m[1] === '-' ? -n : n;
}
function money(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const n = value < 0n ? -value : value;
  if (n % 100n !== 0n) throw new BadRequestException({ code: 'INVALID_ADJUSTMENT_AMOUNT' });
  return `${sign}${n / 100n}`;
}

@Injectable()
export class FinanceAdjustmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    filters: {
      referenceType?: string;
      referenceId?: string;
      currency?: string;
      createdFrom?: string;
      createdTo?: string;
      limit?: string;
      offset?: string;
    },
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const limit = filters.limit === undefined ? 50 : Number(filters.limit);
    const offset = filters.offset === undefined ? 0 : Number(filters.offset);
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isInteger(offset) ||
      offset < 0
    ) {
      throw new BadRequestException({ code: 'INVALID_FINANCE_ADJUSTMENT_PAGINATION' });
    }
    const clauses: string[] = [];
    const values: unknown[] = [];
    const add = (column: string, value: unknown, cast = '') => {
      values.push(value);
      clauses.push(`${column} = ${values.length}${cast}`);
    };
    if (filters.referenceType !== undefined) {
      const type = filters.referenceType.trim().toUpperCase();
      if (
        !FINANCE_ADJUSTMENT_REFERENCE_TYPES.includes(
          type as (typeof FINANCE_ADJUSTMENT_REFERENCE_TYPES)[number],
        )
      ) {
        throw new BadRequestException({ code: 'INVALID_FINANCE_ADJUSTMENT_FILTER' });
      }
      add('reference_type', type);
    }
    if (filters.referenceId !== undefined) {
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          filters.referenceId,
        )
      ) {
        throw new BadRequestException({ code: 'INVALID_FINANCE_ADJUSTMENT_FILTER' });
      }
      add('reference_id', filters.referenceId, '::uuid');
    }
    if (filters.currency !== undefined) {
      const currency = filters.currency.trim().toUpperCase();
      if (currency !== 'IDR')
        throw new BadRequestException({ code: 'INVALID_FINANCE_ADJUSTMENT_FILTER' });
      add('currency', currency);
    }
    if (filters.createdFrom !== undefined) {
      const date = new Date(filters.createdFrom);
      if (!Number.isFinite(date.getTime()))
        throw new BadRequestException({ code: 'INVALID_FINANCE_ADJUSTMENT_FILTER' });
      values.push(date.toISOString());
      clauses.push(`created_at >= ${values.length}::timestamptz`);
    }
    if (filters.createdTo !== undefined) {
      const date = new Date(filters.createdTo);
      if (
        !Number.isFinite(date.getTime()) ||
        (filters.createdFrom && date.getTime() < new Date(filters.createdFrom).getTime())
      ) {
        throw new BadRequestException({ code: 'INVALID_FINANCE_ADJUSTMENT_FILTER' });
      }
      values.push(date.toISOString());
      clauses.push(`created_at <= ${values.length}::timestamptz`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    values.push(limit, offset);
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<AdjustmentRow[]>(
        `SELECT id, reference_type, reference_id, amount::text, currency, reason, reversal_of_adjustment_id,
                idempotency_record_id, created_at
         FROM finance_adjustments ${where}
         ORDER BY created_at DESC, id LIMIT ${values.length - 1} OFFSET ${values.length}`,
        ...values,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'FINANCE_ADJUSTMENT_LIST_READ',
        entityType: 'FINANCE_ADJUSTMENT_QUERY',
        entityId: ctx.requestId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Read FinanceAdjustment reporting records',
        metadata: { limit, offset, returnedCount: rows.length, filtered: clauses.length > 0 },
      });
      return rows;
    });
  }

  async create(
    body: CreateFinanceAdjustmentDto,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const reason = body.reason.trim();
    if (reason.length < 8 || reason.length > 500)
      throw new BadRequestException({ code: 'INVALID_ADJUSTMENT_REASON' });
    if (!key?.trim() || key.trim().length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    const request = {
      referenceType: body.referenceType?.trim().toUpperCase() ?? null,
      referenceId: body.referenceId ?? null,
      amount: body.amount?.trim() ?? null,
      currency: 'IDR',
      reason,
      reversalOfAdjustmentId: body.reversalOfAdjustmentId ?? null,
    };
    const requestHash = digest(request);
    const scope = `finance.adjustment.create:${actor}`;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope,
        key.trim(),
      );
      if (existing[0]) {
        if (existing[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        const replay = await tx.$queryRawUnsafe<AdjustmentRow[]>(
          'SELECT id, reference_type, reference_id, amount::text, currency, reason, reversal_of_adjustment_id, idempotency_record_id, created_at FROM finance_adjustments WHERE id = $1::uuid',
          existing[0].response_reference,
        );
        if (!replay[0]) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay[0];
      }

      const adjustmentId = randomUUID();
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
        adjustmentId,
      );
      if (!inserted[0]) {
        const raced = await tx.$queryRawUnsafe<IdempotencyRow[]>(
          'SELECT request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          scope,
          key.trim(),
        );
        if (!raced[0] || raced[0].request_hash !== requestHash)
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' });
        const replay = await tx.$queryRawUnsafe<AdjustmentRow[]>(
          'SELECT id, reference_type, reference_id, amount::text, currency, reason, reversal_of_adjustment_id, idempotency_record_id, created_at FROM finance_adjustments WHERE id = $1::uuid',
          raced[0].response_reference,
        );
        if (!replay[0]) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return replay[0];
      }

      let referenceType: string;
      let referenceId: string;
      let amount: string;
      let currency: string;
      let reversalOf: string | null = null;

      if (request.reversalOfAdjustmentId) {
        const source = await tx.$queryRawUnsafe<
          Array<{
            id: string;
            reference_type: string;
            reference_id: string;
            amount: string;
            currency: string;
            reversal_of_adjustment_id: string | null;
          }>
        >(
          'SELECT id, reference_type, reference_id, amount::text, currency, reversal_of_adjustment_id FROM finance_adjustments WHERE id = $1::uuid FOR UPDATE',
          request.reversalOfAdjustmentId,
        );
        if (!source[0]) throw new NotFoundException({ code: 'FINANCE_ADJUSTMENT_NOT_FOUND' });
        if (source[0].reversal_of_adjustment_id)
          throw new ConflictException({ code: 'FINANCE_ADJUSTMENT_REVERSAL_NOT_ALLOWED' });
        referenceType = source[0].reference_type;
        referenceId = source[0].reference_id;
        await this.assertReferenceContext(tx, referenceType, referenceId);
        amount = money(-cents(source[0].amount));
        currency = source[0].currency;
        reversalOf = source[0].id;
        if (
          (request.referenceType && request.referenceType !== referenceType) ||
          (request.referenceId && request.referenceId !== referenceId) ||
          (request.amount && cents(request.amount) !== cents(amount)) ||
          (request.currency && request.currency !== currency)
        ) {
          throw new BadRequestException({ code: 'REVERSAL_FIELDS_MUST_MATCH_SOURCE' });
        }
      } else {
        if (!request.referenceType || !request.referenceId || !request.amount) {
          throw new BadRequestException({ code: 'ADJUSTMENT_FIELDS_REQUIRED' });
        }
        referenceType = request.referenceType;
        referenceId = request.referenceId;
        await this.assertReferenceContext(tx, referenceType, referenceId);
        amount = money(cents(request.amount));
        currency = request.currency;
        if (cents(amount) === 0n)
          throw new BadRequestException({ code: 'INVALID_ADJUSTMENT_AMOUNT' });
      }

      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId,
        ctx.sourceIp ?? '',
        ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO finance_adjustments
          (id, reference_type, reference_id, amount, currency, reason, created_by_user_id,
           reversal_of_adjustment_id, idempotency_record_id)
         VALUES ($1::uuid, $2, $3::uuid, $4::numeric, $5, $6, $7::uuid, $8::uuid, $9::uuid)`,
        adjustmentId,
        referenceType,
        referenceId,
        amount,
        currency,
        reason,
        actor,
        reversalOf,
        idempotencyId,
      );
      const result = await tx.$queryRawUnsafe<AdjustmentRow[]>(
        'SELECT id, reference_type, reference_id, amount::text, currency, reason, reversal_of_adjustment_id, idempotency_record_id, created_at FROM finance_adjustments WHERE id = $1::uuid',
        adjustmentId,
      );
      if (!result[0]) throw new ConflictException({ code: 'FINANCE_ADJUSTMENT_RESULT_MISSING' });
      return result[0];
    });
  }
  private async assertReferenceContext(
    tx: QueryExecutor,
    referenceType: string,
    referenceId: string,
  ): Promise<void> {
    if (
      !FINANCE_ADJUSTMENT_REFERENCE_TYPES.includes(
        referenceType as (typeof FINANCE_ADJUSTMENT_REFERENCE_TYPES)[number],
      )
    ) {
      throw new BadRequestException({ code: 'UNSUPPORTED_ADJUSTMENT_REFERENCE_TYPE' });
    }
    const table = referenceTables[referenceType as keyof typeof referenceTables];
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM ${table} WHERE id = $1::uuid LIMIT 1`,
      referenceId,
    );
    if (!rows[0]) {
      throw new NotFoundException({ code: 'FINANCE_ADJUSTMENT_REFERENCE_NOT_FOUND' });
    }
  }
}
