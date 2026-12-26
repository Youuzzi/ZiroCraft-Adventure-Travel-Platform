import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';

@Injectable()
export class ExpenseReadService {
  constructor(private readonly prisma: PrismaService) {}

  async listActiveCategories() {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ id: string; name: string }>>(
      'SELECT id, name FROM expense_categories WHERE is_active = true ORDER BY name ASC, id ASC',
    );
    return { data: rows };
  }

  async list(filters: {
    categoryId?: string; status?: string; from?: string; to?: string; limit?: string; offset?: string;
  }) {
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (filters.categoryId !== undefined && !uuidPattern.test(filters.categoryId)) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_CATEGORY_FILTER' });
    }
    const status = filters.status?.trim().toUpperCase() ?? null;
    if (status !== null && !['RECORDED', 'VOIDED'].includes(status)) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_STATUS_FILTER' });
    }
    const from = filters.from === undefined ? null : new Date(filters.from);
    const to = filters.to === undefined ? null : new Date(filters.to);
    if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime()))
      || (from && to && from.getTime() > to.getTime())) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_DATE_RANGE' });
    }
    const limit = filters.limit === undefined ? 50 : Number(filters.limit);
    const offset = filters.offset === undefined ? 0 : Number(filters.offset);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0) {
      throw new BadRequestException({ code: 'INVALID_EXPENSE_PAGINATION' });
    }
    const rows = await this.prisma.$queryRawUnsafe<Array<{
      id: string; expenseCategoryId: string; categoryName: string; amount: string; currency: string;
      occurredAt: Date; description: string | null; status: string; hasAttachment: boolean;
      voidReason: string | null; voidedAt: Date | null;
    }>>(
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
      filters.categoryId ?? null, status, from, to, limit, offset,
    );
    return { data: rows, meta: { limit, offset } };
  }
}
