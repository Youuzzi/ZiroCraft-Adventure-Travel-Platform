import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';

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
interface IdempotencyRow { id: string; request_hash: string; response_reference: string; }

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value) ?? 'null').digest('hex');
}

@Injectable()
export class ExpenseVoidService {
  constructor(private readonly prisma: PrismaService) {}

  async voidExpense(expenseId: string, reason: string, key: string | undefined, actor: string, ctx: AuditRequestContext) {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 8 || normalizedReason.length > 240) {
      throw new BadRequestException({ code: 'INVALID_VOID_REASON' });
    }
    if (!key?.trim() || key.trim().length > 200) {
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
    const scope = `finance.expense.void:${actor}`;
    const requestHash = digest({ expenseId, reason: normalizedReason });

    return this.prisma.$transaction(async tx => {
      const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope, key.trim(),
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
        idempotencyId, scope, key.trim(), requestHash, expenseId,
      );
      if (!inserted[0]) {
        const raced = await tx.$queryRawUnsafe<IdempotencyRow[]>(
          'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
          scope, key.trim(),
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
      if (locked[0].status !== 'RECORDED') throw new ConflictException({ code: 'EXPENSE_NOT_VOIDABLE' });

      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId, ctx.sourceIp ?? '', ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `UPDATE expenses
         SET status = 'VOIDED', void_reason = $2, voided_at = NOW(),
             voided_by_user_id = $3::uuid, void_provenance_status = 'COMPLETE',
             updated_at = NOW()
         WHERE id = $1::uuid`,
        expenseId, normalizedReason, actor,
      );
      const result = await tx.$queryRawUnsafe<ExpenseRow[]>(
        'SELECT id, status, amount::text, currency, occurred_at, void_reason, voided_at, voided_by_user_id, void_provenance_status FROM expenses WHERE id = $1::uuid',
        expenseId,
      );
      if (!result[0]) throw new ConflictException({ code: 'EXPENSE_VOID_RESULT_MISSING' });
      return result[0];
    });
  }
}
