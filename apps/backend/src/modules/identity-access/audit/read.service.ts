import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';

type AuditRow = {
  id: string;
  actor_type: string | null;
  actor_user_id: string | null;
  actor_reference: string | null;
  actor_display_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  outcome: string;
  request_id: string | null;
  reason: string | null;
  legal_basis_reference: string | null;
  before_data: unknown;
  after_data: unknown;
  metadata: unknown;
  created_at: Date;
};

export type AuditEventFilters = {
  from?: string;
  to?: string;
  actorUserId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  outcome?: string;
  limit?: string;
  offset?: string;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const codePattern = /^[A-Z][A-Z0-9_]{0,119}$/;

@Injectable()
export class AuditReadService {
  constructor(private readonly prisma: PrismaService) {}

  async list(input: AuditEventFilters) {
    const filters = this.normalize(input);
    const args = [
      filters.from,
      filters.to,
      filters.actorUserId,
      filters.action,
      filters.entityType,
      filters.entityId,
      filters.outcome,
    ];
    const rowsSql = [
      'SELECT event.id, event.actor_type, event.actor_user_id, event.actor_reference,',
      'event.actor_display_name, event.action,',
      'event.entity_type, event.entity_id, event.outcome, event.request_id, event.reason,',
      'event.legal_basis_reference, event.before_data, event.after_data, event.metadata, event.created_at',
      'FROM audit_events event',
      'WHERE ($1::timestamptz IS NULL OR event.created_at >= $1::timestamptz)',
      'AND ($2::timestamptz IS NULL OR event.created_at <= $2::timestamptz)',
      'AND ($3::uuid IS NULL OR event.actor_user_id = $3::uuid)',
      'AND ($4::varchar IS NULL OR event.action = $4::varchar)',
      'AND ($5::varchar IS NULL OR event.entity_type = $5::varchar)',
      'AND ($6::uuid IS NULL OR event.entity_id = $6::uuid)',
      'AND ($7::varchar IS NULL OR event.outcome = $7::varchar)',
      'ORDER BY event.created_at DESC, event.id DESC LIMIT $8::integer OFFSET $9::integer',
    ].join(' ');
    const countSql = [
      'SELECT count(*)::bigint AS total FROM audit_events event',
      'WHERE ($1::timestamptz IS NULL OR event.created_at >= $1::timestamptz)',
      'AND ($2::timestamptz IS NULL OR event.created_at <= $2::timestamptz)',
      'AND ($3::uuid IS NULL OR event.actor_user_id = $3::uuid)',
      'AND ($4::varchar IS NULL OR event.action = $4::varchar)',
      'AND ($5::varchar IS NULL OR event.entity_type = $5::varchar)',
      'AND ($6::uuid IS NULL OR event.entity_id = $6::uuid)',
      'AND ($7::varchar IS NULL OR event.outcome = $7::varchar)',
    ].join(' ');
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRawUnsafe<AuditRow[]>(rowsSql, ...args, filters.limit, filters.offset),
      this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(countSql, ...args),
    ]);
    return {
      items: rows.map((row) => this.project(row)),
      meta: { limit: filters.limit, offset: filters.offset, total: Number(totals[0]?.total ?? 0n) },
    };
  }

  async get(id: string) {
    if (!uuidPattern.test(id)) throw new BadRequestException({ code: 'AUDIT_EVENT_ID_INVALID' });
    const sql = [
      'SELECT event.id, event.actor_type, event.actor_user_id, event.actor_reference,',
      'event.actor_display_name, event.action,',
      'event.entity_type, event.entity_id, event.outcome, event.request_id, event.reason,',
      'event.legal_basis_reference, event.before_data, event.after_data, event.metadata, event.created_at',
      'FROM audit_events event',
      'WHERE event.id = $1::uuid LIMIT 1',
    ].join(' ');
    const rows = await this.prisma.$queryRawUnsafe<AuditRow[]>(sql, id);
    if (!rows[0]) throw new NotFoundException({ code: 'AUDIT_EVENT_NOT_FOUND' });
    return this.project(rows[0]);
  }

  private normalize(input: AuditEventFilters) {
    const date = (value: string | undefined, code: string) => {
      if (value === undefined) return null;
      const parsed = new Date(value);
      if (!Number.isFinite(parsed.getTime())) throw new BadRequestException({ code });
      return parsed;
    };
    const from = date(input.from, 'AUDIT_FILTER_FROM_INVALID');
    const to = date(input.to, 'AUDIT_FILTER_TO_INVALID');
    if (from && to && from.getTime() > to.getTime())
      throw new BadRequestException({ code: 'AUDIT_FILTER_RANGE_INVALID' });
    if (input.actorUserId !== undefined && !uuidPattern.test(input.actorUserId))
      throw new BadRequestException({ code: 'AUDIT_FILTER_ACTOR_INVALID' });
    if (input.entityId !== undefined && !uuidPattern.test(input.entityId))
      throw new BadRequestException({ code: 'AUDIT_FILTER_ENTITY_INVALID' });
    if (input.action !== undefined && !codePattern.test(input.action))
      throw new BadRequestException({ code: 'AUDIT_FILTER_ACTION_INVALID' });
    if (input.entityType !== undefined && !codePattern.test(input.entityType))
      throw new BadRequestException({ code: 'AUDIT_FILTER_ENTITY_TYPE_INVALID' });
    if (input.outcome !== undefined && !['SUCCESS', 'DENIED', 'FAILED'].includes(input.outcome))
      throw new BadRequestException({ code: 'AUDIT_FILTER_OUTCOME_INVALID' });
    const limit = input.limit === undefined ? 50 : Number(input.limit);
    const offset = input.offset === undefined ? 0 : Number(input.offset);
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isInteger(offset) ||
      offset < 0 ||
      offset > 1_000_000
    ) {
      throw new BadRequestException({ code: 'AUDIT_FILTER_PAGINATION_INVALID' });
    }
    return {
      from,
      to,
      actorUserId: input.actorUserId ?? null,
      action: input.action ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      outcome: input.outcome ?? null,
      limit,
      offset,
    };
  }

  private project(row: AuditRow) {
    return {
      id: row.id,
      actorType: row.actor_type,
      actorUserId: row.actor_user_id,
      actorName:
        row.actor_display_name ??
        (row.actor_type === 'HUMAN'
          ? 'Pengguna (nama historis tidak tersedia)'
          : (row.actor_reference ?? 'Aktor sistem')),
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      outcome: row.outcome,
      requestId: row.request_id,
      reason: row.reason,
      legalBasisReference: row.legal_basis_reference,
      beforeData: row.before_data,
      afterData: row.after_data,
      metadata: row.metadata,
      createdAt: row.created_at,
    };
  }
}
