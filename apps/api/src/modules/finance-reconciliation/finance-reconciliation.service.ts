import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import type { CreateReconciliationDto } from './dto/create-reconciliation.dto.js';

type Executor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;
interface IdempotencyRow { id: string; request_hash: string; response_reference: string; }
export interface ReconciliationRow {
  id: string; source_type: string; payment_transaction_id: string | null;
  refund_payout_id: string | null; refund_payout_exception_id: string | null;
  payment_exception_resolution_id: string | null; statement_provider: string;
  settlement_account_reference: string; statement_line_reference: string;
  reconciled_amount: string; currency: string; reconciled_at: Date;
  reference_note: string | null; creation_channel: string; reconciled_by_user_id: string | null;
  created_at: Date;
}
const sourceColumns = {
  PAYMENT_TRANSACTION: { column: 'payment_transaction_id', table: 'payment_transactions' },
  REFUND_PAYOUT: { column: 'refund_payout_id', table: 'refund_payouts' },
  REFUND_PAYOUT_EXCEPTION: { column: 'refund_payout_exception_id', table: 'refund_payout_exceptions' },
  PAYMENT_EXCEPTION_RETURN: { column: 'payment_exception_resolution_id', table: 'payment_exception_resolutions' },
} as const;

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value) ?? 'null').digest('hex');
}
function cents(value: string): bigint {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_AMOUNT' });
  return BigInt(match[1] ?? '0') * 100n + BigInt((match[2] ?? '').padEnd(2, '0') || '0');
}
function amountText(value: bigint): string {
  return `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`;
}

@Injectable()
export class FinanceReconciliationService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async list(
    filters: { limit?: number; offset?: number; sourceType?: string; sourceId?: string; statementProvider?: string; settlementAccountReference?: string; reconciledFrom?: string; reconciledTo?: string; },
    actor: string, ctx: AuditRequestContext,
  ) {
    const safeLimit = Math.min(Math.max(Number.isInteger(filters.limit) ? filters.limit! : 50, 1), 100);
    const safeOffset = Math.max(Number.isInteger(filters.offset) ? filters.offset! : 0, 0);
    const clauses: string[] = [];
    const values: unknown[] = [];
    const add = (column: string, value: unknown, cast = '') => { values.push(value); clauses.push(column + ' = $' + values.length + cast); };
    if (filters.sourceType !== undefined) {
      if (!Object.prototype.hasOwnProperty.call(sourceColumns, filters.sourceType)) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' });
      add('rr.source_type', filters.sourceType);
    }
    if (filters.sourceId !== undefined) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(filters.sourceId)) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' });
      const source = filters.sourceType ? sourceColumns[filters.sourceType as keyof typeof sourceColumns] : undefined;
      if (filters.sourceType && source) add('rr.' + source.column, filters.sourceId, '::uuid');
      else { values.push(filters.sourceId); const p = '$' + values.length + '::uuid'; clauses.push('(rr.payment_transaction_id = ' + p + ' OR rr.refund_payout_id = ' + p + ' OR rr.refund_payout_exception_id = ' + p + ' OR rr.payment_exception_resolution_id = ' + p + ')'); }
    }
    if (filters.statementProvider !== undefined) { const v = filters.statementProvider.trim().toUpperCase(); if (!/^[A-Z0-9._-]{2,80}$/.test(v)) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); add('rr.statement_provider', v); }
    if (filters.settlementAccountReference !== undefined) { const v = filters.settlementAccountReference.trim(); if (v.length < 2 || v.length > 180) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); add('rr.settlement_account_reference', v); }
    if (filters.reconciledFrom !== undefined) { const v = new Date(filters.reconciledFrom); if (!Number.isFinite(v.getTime())) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); values.push(v.toISOString()); clauses.push('rr.reconciled_at >= $' + values.length + '::timestamptz'); }
    if (filters.reconciledTo !== undefined) { const v = new Date(filters.reconciledTo); if (!Number.isFinite(v.getTime()) || (filters.reconciledFrom && v.getTime() < new Date(filters.reconciledFrom).getTime())) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); values.push(v.toISOString()); clauses.push('rr.reconciled_at <= $' + values.length + '::timestamptz'); }
    const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';
    values.push(safeLimit, safeOffset);
    const sql = [
      'SELECT rr.id, rr.source_type, rr.payment_transaction_id, rr.refund_payout_id, rr.refund_payout_exception_id, rr.payment_exception_resolution_id, rr.statement_provider,',
      "('****' || RIGHT(rr.settlement_account_reference, 4)) AS settlement_account_reference, ('****' || RIGHT(rr.statement_line_reference, 4)) AS statement_line_reference,",
      'rr.reconciled_amount::text, rr.currency, rr.reconciled_at, rr.reference_note, rr.creation_channel, rr.reconciled_by_user_id, rr.created_at,',
      'EXISTS (SELECT 1 FROM reconciliation_reversals rev WHERE rev.reconciliation_record_id = rr.id) AS is_reversed',
      'FROM reconciliation_records rr', where,
      'ORDER BY rr.reconciled_at DESC, rr.id LIMIT $' + (values.length - 1) + ' OFFSET $' + values.length,
    ].filter(Boolean).join('\n');
    return this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRawUnsafe<Array<ReconciliationRow & { is_reversed: boolean }>>(sql, ...values);
      await this.audit.record(tx, { actorType: 'HUMAN', actorUserId: actor, action: 'FINANCE_RECONCILIATION_LIST_READ', entityType: 'FINANCE_RECONCILIATION_QUERY', entityId: ctx.requestId, outcome: 'SUCCESS', requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent, reason: 'Read masked reconciliation metadata', metadata: { limit: safeLimit, offset: safeOffset, returnedCount: rows.length, masked: true, filtered: clauses.length > 0, hasSourceIdFilter: filters.sourceId !== undefined, hasAccountFilter: filters.settlementAccountReference !== undefined } });
      return rows;
    });
  }

  async create(input: CreateReconciliationDto, key: string | undefined, actor: string, ctx: AuditRequestContext) {
    const source = sourceColumns[input.sourceType];
    if (!source || !key?.trim() || key.trim().length > 200) {
      throw new BadRequestException({ code: 'INVALID_RECONCILIATION_REQUEST' });
    }
    const amount = cents(input.reconciledAmount);
    const reconciledAt = new Date(input.reconciledAt);
    const statementProvider = input.statementProvider.trim().toUpperCase();
    const settlementAccountReference = input.settlementAccountReference.trim();
    const statementLineReference = input.statementLineReference.trim();
    const referenceNote = input.referenceNote.trim();
    const currency = input.currency.trim().toUpperCase();
    if (amount <= 0n || !Number.isFinite(reconciledAt.getTime()) || reconciledAt.getTime() > Date.now()
      || !/^[A-Z0-9._-]{2,80}$/.test(statementProvider)
      || settlementAccountReference.length < 2 || settlementAccountReference.length > 180
      || statementLineReference.length < 2 || statementLineReference.length > 180
      || referenceNote.length < 8 || referenceNote.length > 500
      || !/^[A-Z]{3}$/.test(currency)) {
      throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FACTS' });
    }
    const canonical = {
      sourceType: input.sourceType, sourceId: input.sourceId, statementProvider,
      settlementAccountReference, statementLineReference, reconciledAmount: amountText(amount),
      currency, reconciledAt: reconciledAt.toISOString(), referenceNote,
    };
    const requestHash = digest(canonical);
    const scope = `finance.reconciliation.create:${actor}`;
    const recordId = randomUUID();

    return this.prisma.$transaction(async tx => {
      const idem = await this.claimIdempotency(tx, scope, key.trim(), requestHash, recordId);
      if (idem.replayReference) return this.getById(tx, idem.replayReference);
      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId, ctx.sourceIp ?? '', ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO reconciliation_records (
           id, source_type, ${source.column}, statement_provider,
           settlement_account_reference, statement_line_reference, reconciled_amount,
           currency, reconciled_at, reference_note, creation_channel,
           reconciled_by_user_id, idempotency_record_id
         ) VALUES (
           $1::uuid, $2, $3::uuid, $4, $5, $6, $7::numeric,
           $8, $9::timestamptz, $10, 'ADMIN', $11::uuid, $12::uuid
         )`,
        recordId, input.sourceType, input.sourceId, statementProvider,
        settlementAccountReference, statementLineReference, amountText(amount),
        currency, reconciledAt, referenceNote, actor, idem.id,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'FINANCE_RECONCILIATION_CREATED',
        entityType: 'RECONCILIATION_RECORD', entityId: recordId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        reason: referenceNote,
        metadata: { sourceType: input.sourceType, sourceId: input.sourceId, amount: amountText(amount), currency },
      });
      return this.getById(tx, recordId);
    });
  }

  async reverse(id: string, reasonValue: string, evidenceValue: string, key: string | undefined,
    actor: string, ctx: AuditRequestContext) {
    const reason = reasonValue?.trim() ?? '';
    const evidenceReference = evidenceValue?.trim() ?? '';
    if (reason.length < 8 || reason.length > 500 || evidenceReference.length < 2 || evidenceReference.length > 500
      || !key?.trim() || key.trim().length > 200) {
      throw new BadRequestException({ code: 'INVALID_RECONCILIATION_REVERSAL' });
    }
    const reversalId = randomUUID();
    const canonical = { reconciliationId: id, reason, evidenceReference };
    const requestHash = digest(canonical);
    const scope = `finance.reconciliation.reverse:${actor}`;

    return this.prisma.$transaction(async tx => {
      const initial = await tx.$queryRawUnsafe<Array<{
        source_type: keyof typeof sourceColumns; payment_transaction_id: string | null;
        refund_payout_id: string | null; refund_payout_exception_id: string | null;
        payment_exception_resolution_id: string | null;
      }>>('SELECT source_type, payment_transaction_id, refund_payout_id, refund_payout_exception_id, payment_exception_resolution_id FROM reconciliation_records WHERE id = $1::uuid', id);
      if (!initial[0]) throw new NotFoundException({ code: 'RECONCILIATION_NOT_FOUND' });
      const source = sourceColumns[initial[0].source_type];
      if (!source) throw new ConflictException({ code: 'RECONCILIATION_SOURCE_TYPE_INVALID' });
      const sourceId = initial[0][source.column as keyof typeof initial[0]];
      if (typeof sourceId !== 'string') throw new ConflictException({ code: 'RECONCILIATION_SOURCE_MISSING' });

      // Canonical source is locked before the original match, as required by the Finance lock order.
      await tx.$queryRawUnsafe(`SELECT id FROM ${source.table} WHERE id = $1::uuid FOR UPDATE`, sourceId);
      const originals = await tx.$queryRawUnsafe<Array<{ id: string; reconciled_amount: string }>>(
        'SELECT id, reconciled_amount::text FROM reconciliation_records WHERE id = $1::uuid FOR UPDATE', id,
      );
      if (!originals[0]) throw new NotFoundException({ code: 'RECONCILIATION_NOT_FOUND' });
      const idem = await this.claimIdempotency(tx, scope, key.trim(), requestHash, reversalId);
      if (idem.replayReference) return this.getReversal(tx, idem.replayReference);
      const existing = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM reconciliation_reversals WHERE reconciliation_record_id = $1::uuid', id,
      );
      if (existing[0]) throw new ConflictException({ code: 'RECONCILIATION_ALREADY_REVERSED' });
      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId, ctx.sourceIp ?? '', ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO reconciliation_reversals
          (id, reconciliation_record_id, reversed_amount, reason, evidence_reference,
           reversed_by_user_id, idempotency_record_id)
         VALUES ($1::uuid, $2::uuid, $3::numeric, $4, $5, $6::uuid, $7::uuid)`,
        reversalId, id, originals[0].reconciled_amount, reason, evidenceReference, actor, idem.id,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'FINANCE_RECONCILIATION_REVERSED',
        entityType: 'RECONCILIATION_RECORD', entityId: id, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        reason, metadata: { reversalId, reversedAmount: originals[0].reconciled_amount, evidenceReference },
      });
      return this.getReversal(tx, reversalId);
    });
  }

  private async claimIdempotency(tx: Executor, scope: string, key: string, hash: string, responseId: string) {
    const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope, key,
    );
    if (existing[0]) {
      if (existing[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
      return { id: existing[0].id, replayReference: existing[0].response_reference };
    }
    const id = randomUUID();
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
       VALUES ($1::uuid, $2, $3, $4, $5::uuid) ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
      id, scope, key, hash, responseId,
    );
    if (!inserted[0]) {
      const raced = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope, key,
      );
      if (!raced[0] || raced[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
      return { id: raced[0].id, replayReference: raced[0].response_reference };
    }
    return { id, replayReference: null as string | null };
  }

  private async getById(tx: Executor, id: string): Promise<ReconciliationRow> {
    const rows = await tx.$queryRawUnsafe<ReconciliationRow[]>(
      'SELECT * FROM reconciliation_records WHERE id = $1::uuid', id,
    );
    if (!rows[0]) throw new ConflictException({ code: 'RECONCILIATION_RESULT_MISSING' });
    return rows[0];
  }
  private async getReversal(tx: Executor, id: string) {
    const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
      'SELECT * FROM reconciliation_reversals WHERE id = $1::uuid', id,
    );
    if (!rows[0]) throw new ConflictException({ code: 'RECONCILIATION_REVERSAL_RESULT_MISSING' });
    return rows[0];
  }
}
 + values.length)); };
    if (filters.sourceType !== undefined) {
      if (!Object.prototype.hasOwnProperty.call(sourceColumns, filters.sourceType)) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' });
      add(p => `source_type = ${p}`, filters.sourceType);
    }
    if (filters.sourceId !== undefined) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(filters.sourceId)) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' });
      const source = filters.sourceType ? sourceColumns[filters.sourceType as keyof typeof sourceColumns] : undefined;
      if (filters.sourceType && source) add(p => `${source.column} = ${p}::uuid`, filters.sourceId);
      else add(p => `(payment_transaction_id = ${p}::uuid OR refund_payout_id = ${p}::uuid OR refund_payout_exception_id = ${p}::uuid OR payment_exception_resolution_id = ${p}::uuid)`, filters.sourceId);
    }
    if (filters.statementProvider !== undefined) { const v = filters.statementProvider.trim().toUpperCase(); if (!/^[A-Z0-9._-]{2,80}$/.test(v)) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); add(p => `statement_provider = ${p}`, v); }
    if (filters.settlementAccountReference !== undefined) { const v = filters.settlementAccountReference.trim(); if (v.length < 2 || v.length > 180) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); add(p => `settlement_account_reference = ${p}`, v); }
    if (filters.reconciledFrom !== undefined) { const v = new Date(filters.reconciledFrom); if (!Number.isFinite(v.getTime())) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); add(p => `reconciled_at >= ${p}::timestamptz`, v.toISOString()); }
    if (filters.reconciledTo !== undefined) { const v = new Date(filters.reconciledTo); if (!Number.isFinite(v.getTime()) || (filters.reconciledFrom && v.getTime() < new Date(filters.reconciledFrom).getTime())) throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FILTER' }); add(p => `reconciled_at <= ${p}::timestamptz`, v.toISOString()); }
    values.push(safeLimit, safeOffset); const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRawUnsafe<Array<ReconciliationRow & { is_reversed: boolean }>>(
        `SELECT rr.id, rr.source_type, rr.payment_transaction_id, rr.refund_payout_id, rr.refund_payout_exception_id, rr.payment_exception_resolution_id, rr.statement_provider,
                ('****' || RIGHT(rr.settlement_account_reference, 4)) AS settlement_account_reference,
                ('****' || RIGHT(rr.statement_line_reference, 4)) AS statement_line_reference,
                rr.reconciled_amount::text, rr.currency, rr.reconciled_at, rr.reference_note, rr.creation_channel, rr.reconciled_by_user_id, rr.created_at,
                EXISTS (SELECT 1 FROM reconciliation_reversals rev WHERE rev.reconciliation_record_id = rr.id) AS is_reversed
         FROM reconciliation_records rr ${where} ORDER BY rr.reconciled_at DESC, rr.id LIMIT ${values.length - 1} OFFSET ${values.length}`,
        ...values,
      );
      await this.audit.record(tx, { actorType: 'HUMAN', actorUserId: actor, action: 'FINANCE_RECONCILIATION_LIST_READ', entityType: 'FINANCE_RECONCILIATION_QUERY', entityId: ctx.requestId, outcome: 'SUCCESS', requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent, reason: 'Read masked reconciliation metadata', metadata: { limit: safeLimit, offset: safeOffset, returnedCount: rows.length, masked: true, filtered: clauses.length > 0, hasSourceIdFilter: filters.sourceId !== undefined, hasAccountFilter: filters.settlementAccountReference !== undefined } });
      return rows;
    });
  }

  async create(input: CreateReconciliationDto, key: string | undefined, actor: string, ctx: AuditRequestContext) {
    const source = sourceColumns[input.sourceType];
    if (!source || !key?.trim() || key.trim().length > 200) {
      throw new BadRequestException({ code: 'INVALID_RECONCILIATION_REQUEST' });
    }
    const amount = cents(input.reconciledAmount);
    const reconciledAt = new Date(input.reconciledAt);
    const statementProvider = input.statementProvider.trim().toUpperCase();
    const settlementAccountReference = input.settlementAccountReference.trim();
    const statementLineReference = input.statementLineReference.trim();
    const referenceNote = input.referenceNote.trim();
    const currency = input.currency.trim().toUpperCase();
    if (amount <= 0n || !Number.isFinite(reconciledAt.getTime()) || reconciledAt.getTime() > Date.now()
      || !/^[A-Z0-9._-]{2,80}$/.test(statementProvider)
      || settlementAccountReference.length < 2 || settlementAccountReference.length > 180
      || statementLineReference.length < 2 || statementLineReference.length > 180
      || referenceNote.length < 8 || referenceNote.length > 500
      || !/^[A-Z]{3}$/.test(currency)) {
      throw new BadRequestException({ code: 'INVALID_RECONCILIATION_FACTS' });
    }
    const canonical = {
      sourceType: input.sourceType, sourceId: input.sourceId, statementProvider,
      settlementAccountReference, statementLineReference, reconciledAmount: amountText(amount),
      currency, reconciledAt: reconciledAt.toISOString(), referenceNote,
    };
    const requestHash = digest(canonical);
    const scope = `finance.reconciliation.create:${actor}`;
    const recordId = randomUUID();

    return this.prisma.$transaction(async tx => {
      const idem = await this.claimIdempotency(tx, scope, key.trim(), requestHash, recordId);
      if (idem.replayReference) return this.getById(tx, idem.replayReference);
      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId, ctx.sourceIp ?? '', ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO reconciliation_records (
           id, source_type, ${source.column}, statement_provider,
           settlement_account_reference, statement_line_reference, reconciled_amount,
           currency, reconciled_at, reference_note, creation_channel,
           reconciled_by_user_id, idempotency_record_id
         ) VALUES (
           $1::uuid, $2, $3::uuid, $4, $5, $6, $7::numeric,
           $8, $9::timestamptz, $10, 'ADMIN', $11::uuid, $12::uuid
         )`,
        recordId, input.sourceType, input.sourceId, statementProvider,
        settlementAccountReference, statementLineReference, amountText(amount),
        currency, reconciledAt, referenceNote, actor, idem.id,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'FINANCE_RECONCILIATION_CREATED',
        entityType: 'RECONCILIATION_RECORD', entityId: recordId, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        reason: referenceNote,
        metadata: { sourceType: input.sourceType, sourceId: input.sourceId, amount: amountText(amount), currency },
      });
      return this.getById(tx, recordId);
    });
  }

  async reverse(id: string, reasonValue: string, evidenceValue: string, key: string | undefined,
    actor: string, ctx: AuditRequestContext) {
    const reason = reasonValue?.trim() ?? '';
    const evidenceReference = evidenceValue?.trim() ?? '';
    if (reason.length < 8 || reason.length > 500 || evidenceReference.length < 2 || evidenceReference.length > 500
      || !key?.trim() || key.trim().length > 200) {
      throw new BadRequestException({ code: 'INVALID_RECONCILIATION_REVERSAL' });
    }
    const reversalId = randomUUID();
    const canonical = { reconciliationId: id, reason, evidenceReference };
    const requestHash = digest(canonical);
    const scope = `finance.reconciliation.reverse:${actor}`;

    return this.prisma.$transaction(async tx => {
      const initial = await tx.$queryRawUnsafe<Array<{
        source_type: keyof typeof sourceColumns; payment_transaction_id: string | null;
        refund_payout_id: string | null; refund_payout_exception_id: string | null;
        payment_exception_resolution_id: string | null;
      }>>('SELECT source_type, payment_transaction_id, refund_payout_id, refund_payout_exception_id, payment_exception_resolution_id FROM reconciliation_records WHERE id = $1::uuid', id);
      if (!initial[0]) throw new NotFoundException({ code: 'RECONCILIATION_NOT_FOUND' });
      const source = sourceColumns[initial[0].source_type];
      if (!source) throw new ConflictException({ code: 'RECONCILIATION_SOURCE_TYPE_INVALID' });
      const sourceId = initial[0][source.column as keyof typeof initial[0]];
      if (typeof sourceId !== 'string') throw new ConflictException({ code: 'RECONCILIATION_SOURCE_MISSING' });

      // Canonical source is locked before the original match, as required by the Finance lock order.
      await tx.$queryRawUnsafe(`SELECT id FROM ${source.table} WHERE id = $1::uuid FOR UPDATE`, sourceId);
      const originals = await tx.$queryRawUnsafe<Array<{ id: string; reconciled_amount: string }>>(
        'SELECT id, reconciled_amount::text FROM reconciliation_records WHERE id = $1::uuid FOR UPDATE', id,
      );
      if (!originals[0]) throw new NotFoundException({ code: 'RECONCILIATION_NOT_FOUND' });
      const idem = await this.claimIdempotency(tx, scope, key.trim(), requestHash, reversalId);
      if (idem.replayReference) return this.getReversal(tx, idem.replayReference);
      const existing = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM reconciliation_reversals WHERE reconciliation_record_id = $1::uuid', id,
      );
      if (existing[0]) throw new ConflictException({ code: 'RECONCILIATION_ALREADY_REVERSED' });
      await tx.$queryRawUnsafe(
        `SELECT set_config('app.request_id', $1, true),
                set_config('app.source_ip', $2, true),
                set_config('app.user_agent', $3, true)`,
        ctx.requestId, ctx.sourceIp ?? '', ctx.userAgent ?? '',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO reconciliation_reversals
          (id, reconciliation_record_id, reversed_amount, reason, evidence_reference,
           reversed_by_user_id, idempotency_record_id)
         VALUES ($1::uuid, $2::uuid, $3::numeric, $4, $5, $6::uuid, $7::uuid)`,
        reversalId, id, originals[0].reconciled_amount, reason, evidenceReference, actor, idem.id,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN', actorUserId: actor, action: 'FINANCE_RECONCILIATION_REVERSED',
        entityType: 'RECONCILIATION_RECORD', entityId: id, outcome: 'SUCCESS',
        requestId: ctx.requestId, sourceIp: ctx.sourceIp, userAgent: ctx.userAgent,
        reason, metadata: { reversalId, reversedAmount: originals[0].reconciled_amount, evidenceReference },
      });
      return this.getReversal(tx, reversalId);
    });
  }

  private async claimIdempotency(tx: Executor, scope: string, key: string, hash: string, responseId: string) {
    const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope, key,
    );
    if (existing[0]) {
      if (existing[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
      return { id: existing[0].id, replayReference: existing[0].response_reference };
    }
    const id = randomUUID();
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
       VALUES ($1::uuid, $2, $3, $4, $5::uuid) ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
      id, scope, key, hash, responseId,
    );
    if (!inserted[0]) {
      const raced = await tx.$queryRawUnsafe<IdempotencyRow[]>(
        'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
        scope, key,
      );
      if (!raced[0] || raced[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
      return { id: raced[0].id, replayReference: raced[0].response_reference };
    }
    return { id, replayReference: null as string | null };
  }

  private async getById(tx: Executor, id: string): Promise<ReconciliationRow> {
    const rows = await tx.$queryRawUnsafe<ReconciliationRow[]>(
      'SELECT * FROM reconciliation_records WHERE id = $1::uuid', id,
    );
    if (!rows[0]) throw new ConflictException({ code: 'RECONCILIATION_RESULT_MISSING' });
    return rows[0];
  }
  private async getReversal(tx: Executor, id: string) {
    const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
      'SELECT * FROM reconciliation_reversals WHERE id = $1::uuid', id,
    );
    if (!rows[0]) throw new ConflictException({ code: 'RECONCILIATION_REVERSAL_RESULT_MISSING' });
    return rows[0];
  }
}
