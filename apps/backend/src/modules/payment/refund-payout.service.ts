import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { MediaRuntimeService } from '../media/runtime.service.js';
import { MediaStorageGateway } from '../media/storage.gateway.js';

type Tx = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;
type RefundRow = {
  id: string;
  booking_id: string;
  booking_reference: string;
  participant_reference: string | null;
  booking_participant_id: string | null;
  booking_cancellation_request_id: string | null;
  departure_cancellation_remedy_id: string | null;
  status: string;
  requested_amount: string;
  approved_amount: string | null;
  currency: string;
};
type AttemptRow = {
  id: string;
  refund_id: string;
  attempt_number: number;
  intended_amount: string;
  currency: string;
  status: string;
  external_reference: string;
  attempted_at: Date;
  payout_id: string | null;
};
type IdempotencyRow = {
  request_hash: string;
  response_snapshot: Record<string, unknown> | null;
  expires_at: Date | null;
};
type UploadIntentRow = { id: string; media_asset_id: string; status: string; purpose: string };
type AssetRow = {
  id: string;
  storage_key: string;
  storage_object_version: string | null;
  purpose: string;
  visibility: string;
  scan_status: string;
  storage_delete_reserved_at: Date | null;
  storage_delete_started_at: Date | null;
  storage_deleted_at: Date | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MONEY = /^(?:0|[1-9][0-9]{0,11})(?:\.00)?$/;
const MAX_PROOF_BYTES = 10 * 1024 * 1024;

function amountMinor(value: string): bigint {
  const normalized = value.trim();
  if (!MONEY.test(normalized))
    throw new BadRequestException({ code: 'REFUND_PAYOUT_AMOUNT_INVALID' });
  const [whole] = normalized.split('.');
  return BigInt(whole!);
}
function amountText(value: bigint): string {
  return value.toString();
}
function digest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}
function requiredKey(value: string | undefined): string {
  const key = value?.trim() ?? '';
  if (key.length < 16 || key.length > 128 || !/^[\x21-\x7E]+$/.test(key)) {
    throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
  }
  return key;
}
function requiredReason(value: string | undefined, code = 'REFUND_PAYOUT_REASON_INVALID'): string {
  const reason = value?.trim() ?? '';
  if (reason.length < 8 || reason.length > 240) throw new BadRequestException({ code });
  return reason;
}

@Injectable()
export class RefundPayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly mediaRuntime: MediaRuntimeService,
    private readonly storage: MediaStorageGateway,
  ) {}

  async listRefunds(
    filters: { status?: string; q?: string; limit?: number; offset?: number },
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const status = filters.status?.trim() || null;
    const query = filters.q?.trim() || null;
    const limit = Math.min(Math.max(Number.isInteger(filters.limit) ? filters.limit! : 50, 1), 100);
    const offset = Math.max(Number.isInteger(filters.offset) ? filters.offset! : 0, 0);
    const allowed = new Set([
      'REQUESTED',
      'APPROVED',
      'REJECTED',
      'PROCESSING',
      'PAID',
      'CANCELLED',
    ]);
    if (status && !allowed.has(status))
      throw new BadRequestException({ code: 'REFUND_STATUS_FILTER_INVALID' });
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT refund.id::text AS "refundId", booking.booking_reference AS "bookingReference",
                participant.participant_reference AS "participantReference", refund.status,
                refund.requested_amount::text AS "requestedAmount",
                refund.approved_amount::text AS "approvedAmount", refund.currency,
                refund.requested_at AS "requestedAt", refund.decided_at AS "decidedAt",
                (SELECT count(*)::integer FROM refund_payout_attempts attempt WHERE attempt.refund_id = refund.id)
                  AS "payoutAttemptCount"
         FROM refunds refund
         JOIN bookings booking ON booking.id = refund.booking_id
         LEFT JOIN booking_participants participant ON participant.id = refund.booking_participant_id AND participant.booking_id = refund.booking_id
         WHERE ($1::varchar IS NULL OR refund.status = $1)
           AND ($2::varchar IS NULL OR booking.booking_reference ILIKE '%' || $2 || '%'
             OR COALESCE(participant.participant_reference, '') ILIKE '%' || $2 || '%')
         ORDER BY refund.requested_at DESC, refund.id
         LIMIT $3 OFFSET $4`,
        status,
        query,
        limit,
        offset,
      );
      const counts = await tx.$queryRawUnsafe<Array<{ total: bigint | number }>>(
        `SELECT count(*)::bigint AS total FROM refunds refund
         JOIN bookings booking ON booking.id = refund.booking_id
         LEFT JOIN booking_participants participant ON participant.id = refund.booking_participant_id
         WHERE ($1::varchar IS NULL OR refund.status = $1)
           AND ($2::varchar IS NULL OR booking.booking_reference ILIKE '%' || $2 || '%'
             OR COALESCE(participant.participant_reference, '') ILIKE '%' || $2 || '%')`,
        status,
        query,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_LIST_READ',
        entityType: 'REFUND_LIST_QUERY',
        entityId: randomUUID(),
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Read masked Refund list',
        metadata: { status, query, limit, offset, returnedCount: rows.length },
      });
      return { data: rows, meta: { total: Number(counts[0]?.total ?? 0), limit, offset } };
    });
  }

  async listAttempts(refundId: string, actor: string, ctx: AuditRequestContext) {
    this.assertUuid(refundId, 'REFUND_ID_INVALID');
    return this.prisma.$transaction(async (tx) => {
      const refunds = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM refunds WHERE id = $1::uuid',
        refundId,
      );
      if (!refunds[0]) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
      const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT attempt.id::text AS "attemptId", attempt.attempt_number AS "attemptNumber",
                attempt.intended_amount::text AS "intendedAmount", attempt.currency, attempt.status,
                attempt.external_reference AS "externalReference", attempt.attempted_at AS "attemptedAt",
                attempt.failure_code AS "failureCode", attempt.failure_reason AS "failureReason",
                payout.id::text AS "payoutId", payout.payout_reference AS "payoutReference",
                payout.paid_at AS "paidAt", payout.proof_media_asset_id IS NOT NULL AS "hasProof",
                proof.upload_intent_id AS "proofUploadIntentId", proof.upload_status AS "proofUploadStatus",
                proof.scan_status AS "proofScanStatus"
         FROM refund_payout_attempts attempt
         LEFT JOIN refund_payouts payout ON payout.id = attempt.payout_id AND payout.refund_id = attempt.refund_id
         LEFT JOIN LATERAL (
           SELECT intent.id::text AS upload_intent_id, intent.status AS upload_status, asset.scan_status
           FROM media_asset_upload_intents intent
           JOIN media_assets asset ON asset.id = intent.media_asset_id
           WHERE intent.refund_payout_attempt_id = attempt.id AND intent.purpose = 'REFUND_PROOF'
           ORDER BY intent.created_at DESC, intent.id DESC LIMIT 1
         ) proof ON TRUE
         WHERE attempt.refund_id = $1::uuid
         ORDER BY attempt.attempt_number DESC`,
        refundId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_ATTEMPT_LIST_READ',
        entityType: 'REFUND',
        entityId: refundId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Read Refund payout attempt history',
        metadata: { returnedCount: rows.length },
      });
      return { data: rows };
    });
  }

  async createAttempt(
    refundId: string,
    input: { intendedAmount: string; externalReference: string },
    keyInput: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    this.assertUuid(refundId, 'REFUND_ID_INVALID');
    const key = requiredKey(keyInput);
    const externalReference = input.externalReference.trim();
    const amount = amountMinor(input.intendedAmount);
    if (amount <= 0n || externalReference.length < 2 || externalReference.length > 180) {
      throw new BadRequestException({ code: 'REFUND_PAYOUT_ATTEMPT_INVALID' });
    }
    const canonical = { refundId, intendedAmount: amountText(amount), externalReference };
    const requestHash = digest(canonical);
    const attemptId = randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.readIdempotency(
        tx,
        'payment.refund.payout.create',
        key,
        requestHash,
      );
      if (replay) return replay;
      const refund = await this.lockRefund(tx, refundId);
      if (
        refund.status !== 'APPROVED' ||
        !refund.approved_amount ||
        amountMinor(refund.approved_amount) !== amount
      ) {
        throw new ConflictException({ code: 'REFUND_NOT_READY_FOR_PAYOUT' });
      }
      await this.assertCustomerCancellationApproved(tx, refund);
      const payouts = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM refund_payouts WHERE refund_id = $1::uuid FOR UPDATE',
        refundId,
      );
      if (payouts.length) throw new ConflictException({ code: 'REFUND_ALREADY_PAID' });
      const activeAttempts = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        "SELECT id FROM refund_payout_attempts WHERE refund_id = $1::uuid AND status IN ('PENDING', 'UNKNOWN') FOR UPDATE",
        refundId,
      );
      if (activeAttempts.length)
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_ALREADY_ACTIVE' });
      const previous = await tx.$queryRawUnsafe<Array<{ next_number: number }>>(
        'SELECT COALESCE(MAX(attempt_number), 0)::integer + 1 AS next_number FROM refund_payout_attempts WHERE refund_id = $1::uuid',
        refundId,
      );
      const attemptNumber = previous[0]?.next_number ?? 1;
      const inserted = await tx.$queryRawUnsafe<Array<{ attempted_at: Date }>>(
        `INSERT INTO refund_payout_attempts
          (id, refund_id, attempt_number, intended_amount, currency, status, attempted_at,
           external_reference, initiated_by_user_id)
         VALUES ($1::uuid, $2::uuid, $3::integer, $4::numeric, $5, 'PENDING',
                 clock_timestamp(), $6, $7::uuid)
         RETURNING attempted_at`,
        attemptId,
        refundId,
        attemptNumber,
        amountText(amount),
        refund.currency,
        externalReference,
        actor,
      );
      if (!inserted[0]) throw new Error('REFUND_PAYOUT_ATTEMPT_CREATE_FAILED');
      const changed = await tx.$executeRawUnsafe(
        "UPDATE refunds SET status = 'PROCESSING' WHERE id = $1::uuid AND status = 'APPROVED'",
        refundId,
      );
      if (changed !== 1) throw new ConflictException({ code: 'REFUND_NOT_READY_FOR_PAYOUT' });
      const response = {
        refundId,
        attemptId,
        attemptNumber,
        status: 'PENDING',
        intendedAmount: amountText(amount),
        currency: refund.currency.trim(),
        externalReference,
        attemptedAt: inserted[0].attempted_at.toISOString(),
      };
      await this.saveIdempotency(
        tx,
        'payment.refund.payout.create',
        key,
        requestHash,
        attemptId,
        response,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_ATTEMPT_CREATED',
        entityType: 'REFUND_PAYOUT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Canonical Refund payout attempt created',
        metadata: {
          refundId,
          attemptNumber,
          intendedAmount: amountText(amount),
          currency: refund.currency.trim(),
          externalReference,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'payment.refund.payout.attempt.created:' + attemptId,
        eventType: 'payment.refund.payout.attempt.created.v1',
        eventVersion: 1,
        aggregateType: 'REFUND',
        aggregateId: refundId,
        payload: {
          refundId,
          payoutAttemptId: attemptId,
          attemptNumber,
          intendedAmount: amountText(amount),
          currency: refund.currency.trim(),
        },
      });
      return response;
    });
  }

  async createProofUploadIntent(
    refundId: string,
    attemptId: string,
    input: {
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      checksumSha256: string;
    },
    keyInput: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    this.assertUuid(refundId, 'REFUND_ID_INVALID');
    this.assertUuid(attemptId, 'REFUND_PAYOUT_ATTEMPT_ID_INVALID');
    const key = requiredKey(keyInput);
    const filename = input.originalFilename.trim().replace(/[\\/\u0000-\u001f]/g, '_');
    if (
      !filename ||
      filename.length > 255 ||
      !['image/jpeg', 'image/png'].includes(input.mimeType) ||
      !Number.isInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > MAX_PROOF_BYTES ||
      !/^[a-f0-9]{64}$/i.test(input.checksumSha256)
    ) {
      throw new BadRequestException({ code: 'INVALID_REFUND_PROOF_FILE_METADATA' });
    }
    const canonical = {
      refundId,
      attemptId,
      originalFilename: filename,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256.toLowerCase(),
    };
    const requestHash = digest(canonical);
    const scope = 'payment.refund.payout.proof.create';
    const creation = await this.prisma.$transaction(async (tx) => {
      const replay = await this.readIdempotency(tx, scope, key, requestHash);
      if (replay) {
        const saved = replay as {
          mediaAssetId?: unknown;
          uploadIntentId?: unknown;
          attemptId?: unknown;
          storageKey?: unknown;
          expiresAt?: unknown;
        };
        if (
          typeof saved.mediaAssetId !== 'string' ||
          typeof saved.uploadIntentId !== 'string' ||
          typeof saved.attemptId !== 'string' ||
          typeof saved.storageKey !== 'string' ||
          typeof saved.expiresAt !== 'string' ||
          saved.attemptId !== attemptId
        ) {
          throw new ConflictException({ code: 'IDEMPOTENCY_RESPONSE_UNAVAILABLE' });
        }
        return {
          mediaAssetId: saved.mediaAssetId,
          uploadIntentId: saved.uploadIntentId,
          attemptId: saved.attemptId,
          storageKey: saved.storageKey,
          expiresAt: new Date(saved.expiresAt),
        };
      }
      const refund = await this.lockRefund(tx, refundId);
      if (refund.status !== 'PROCESSING')
        throw new ConflictException({ code: 'REFUND_NOT_PROCESSING' });
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id, refund_id, attempt_number, intended_amount::text AS intended_amount, currency, status, external_reference, attempted_at, payout_id FROM refund_payout_attempts WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE',
        attemptId,
        refundId,
      );
      const attempt = attempts[0];
      if (
        !attempt ||
        !['PENDING', 'UNKNOWN'].includes(attempt.status) ||
        attempt.payout_id !== null
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_NOT_ACTIVE' });
      }
      const active = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT intent.id FROM media_asset_upload_intents intent
         JOIN media_assets asset ON asset.id = intent.media_asset_id
         WHERE intent.refund_payout_attempt_id = $1::uuid
           AND ((intent.status = 'AUTHORIZED' AND intent.expires_at > clock_timestamp())
             OR (intent.status = 'UPLOADED' AND asset.scan_status IN ('PENDING_SCAN','CLEAN')))
         FOR UPDATE OF intent`,
        attemptId,
      );
      if (active.length)
        throw new ConflictException({ code: 'REFUND_PROOF_UPLOAD_ALREADY_ACTIVE' });
      const assetId = randomUUID();
      const intentId = randomUUID();
      const storageKey = 'private/quarantine/refund_proof/' + assetId;
      const intentRows = await tx.$queryRawUnsafe<Array<{ expires_at: Date }>>(
        `INSERT INTO media_asset_upload_intents
          (id, media_asset_id, purpose, refund_payout_attempt_id, status, expires_at,
           created_by_user_id, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, 'REFUND_PROOF', $3::uuid, 'AUTHORIZED',
                 clock_timestamp() + INTERVAL '15 minutes', $4::uuid, clock_timestamp(), clock_timestamp())
         RETURNING expires_at`,
        intentId,
        assetId,
        attemptId,
        actor,
      );
      if (!intentRows[0])
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_INTENT_CREATE_FAILED' });
      const expiresAt = intentRows[0].expires_at;
      const response = {
        mediaAssetId: assetId,
        uploadIntentId: intentId,
        attemptId,
        storageKey,
        expiresAt: expiresAt.toISOString(),
      };
      await this.saveIdempotency(tx, scope, key, requestHash, intentId, response);
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_PROOF_INTENT_CREATED',
        entityType: 'REFUND_PAYOUT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Restricted canonical Refund payout proof upload intent created',
        metadata: {
          refundId,
          mediaAssetId: assetId,
          uploadIntentId: intentId,
          purpose: 'REFUND_PROOF',
        },
      });
      return { ...response, created: true };
    });
    const target = await this.mediaRuntime.issueRefundPayoutAttemptProofUploadTarget(
      {
        mediaAssetId: creation.mediaAssetId,
        uploadIntentId: creation.uploadIntentId,
        attemptId,
        storageKey: creation.storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256.toLowerCase(),
      },
      actor,
      ctx,
    );
    return {
      uploadIntentId: creation.uploadIntentId,
      mediaAssetId: creation.mediaAssetId,
      purpose: 'REFUND_PROOF',
      visibility: 'RESTRICTED',
      uploadExpiresAt: target.expiresAt,
      uploadMethod: target.method,
      uploadUrl: target.url,
      uploadHeaders: target.headers,
    };
  }

  async completeProofUpload(
    refundId: string,
    attemptId: string,
    uploadIntentId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const mediaAssetId = await this.prisma.$transaction(async (tx) => {
      const refund = await this.lockRefund(tx, refundId);
      if (refund.status !== 'PROCESSING')
        throw new ConflictException({ code: 'REFUND_NOT_PROCESSING' });
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id, refund_id, attempt_number, intended_amount::text AS intended_amount, currency, status, external_reference, attempted_at, payout_id FROM refund_payout_attempts WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE',
        attemptId,
        refundId,
      );
      if (!attempts[0] || !['PENDING', 'UNKNOWN'].includes(attempts[0].status)) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_NOT_ACTIVE' });
      }
      const intents = await tx.$queryRawUnsafe<Array<{ media_asset_id: string }>>(
        "SELECT media_asset_id FROM media_asset_upload_intents WHERE id = $1::uuid AND refund_payout_attempt_id = $2::uuid AND purpose = 'REFUND_PROOF' FOR UPDATE",
        uploadIntentId,
        attemptId,
      );
      if (!intents[0])
        throw new NotFoundException({ code: 'REFUND_PAYOUT_PROOF_INTENT_NOT_FOUND' });
      return intents[0].media_asset_id;
    });
    return this.mediaRuntime.completeRefundPayoutAttemptProofUpload(
      mediaAssetId,
      attemptId,
      actor,
      ctx,
    );
  }

  async markUnknown(
    refundId: string,
    attemptId: string,
    input: { reason: string; providerReference?: string },
    keyInput: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    this.assertUuid(refundId, 'REFUND_ID_INVALID');
    this.assertUuid(attemptId, 'REFUND_PAYOUT_ATTEMPT_ID_INVALID');
    const key = requiredKey(keyInput);
    const reason = requiredReason(input.reason);
    const providerReference = input.providerReference?.trim() || null;
    if (providerReference && providerReference.length > 180)
      throw new BadRequestException({ code: 'PROVIDER_REFERENCE_INVALID' });
    const canonical = { refundId, attemptId, reason, providerReference };
    const requestHash = digest(canonical);
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.readIdempotency(
        tx,
        'payment.refund.payout.unknown',
        key,
        requestHash,
      );
      if (replay) return replay;
      const refund = await this.lockRefund(tx, refundId);
      if (refund.status !== 'PROCESSING')
        throw new ConflictException({ code: 'REFUND_NOT_PROCESSING' });
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id, refund_id, attempt_number, intended_amount::text AS intended_amount, currency, status, external_reference, attempted_at, payout_id FROM refund_payout_attempts WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE',
        attemptId,
        refundId,
      );
      const attempt = attempts[0];
      if (!attempt || attempt.status !== 'PENDING' || attempt.payout_id !== null) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_NOT_PENDING' });
      }
      const changed = await tx.$executeRawUnsafe(
        "UPDATE refund_payout_attempts SET status = 'UNKNOWN', external_reference = COALESCE($2::varchar, external_reference) WHERE id = $1::uuid AND status = 'PENDING'",
        attemptId,
        providerReference,
      );
      if (changed !== 1)
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      const response = {
        refundId,
        attemptId,
        status: 'UNKNOWN',
        externalReference: providerReference ?? attempt.external_reference,
      };
      await this.saveIdempotency(
        tx,
        'payment.refund.payout.unknown',
        key,
        requestHash,
        attemptId,
        response,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_ATTEMPT_MARKED_UNKNOWN',
        entityType: 'REFUND_PAYOUT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: { refundId, providerReference, status: 'UNKNOWN' },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'payment.refund.payout.attempt.unknown:' + attemptId,
        eventType: 'payment.refund.payout.attempt.unknown.v1',
        eventVersion: 1,
        aggregateType: 'REFUND',
        aggregateId: refundId,
        payload: { refundId, payoutAttemptId: attemptId, status: 'UNKNOWN' },
      });
      return response;
    });
  }

  async completeAttempt(
    refundId: string,
    attemptId: string,
    input: {
      decision: 'SUCCEEDED' | 'FAILED';
      amount?: string;
      payoutReference?: string;
      proofUploadIntentId?: string;
      paidAt?: string;
      failureCode?: string;
      failureReason?: string;
      verificationReference?: string;
    },
    keyInput: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    this.assertUuid(refundId, 'REFUND_ID_INVALID');
    this.assertUuid(attemptId, 'REFUND_PAYOUT_ATTEMPT_ID_INVALID');
    const key = requiredKey(keyInput);
    if (!['SUCCEEDED', 'FAILED'].includes(input.decision))
      throw new BadRequestException({ code: 'REFUND_PAYOUT_DECISION_INVALID' });
    const canonical = { refundId, attemptId, ...input };
    const requestHash = digest(canonical);
    return this.prisma.$transaction(async (tx) => {
      const replay = await this.readIdempotency(
        tx,
        'payment.refund.payout.complete',
        key,
        requestHash,
      );
      if (replay) return replay;
      const refund = await this.lockRefund(tx, refundId);
      if (refund.status !== 'PROCESSING' || !refund.approved_amount)
        throw new ConflictException({ code: 'REFUND_NOT_PROCESSING' });
      if (input.decision === 'SUCCEEDED') await this.assertCustomerCancellationApproved(tx, refund);
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id, refund_id, attempt_number, intended_amount::text AS intended_amount, currency, status, external_reference, attempted_at, payout_id FROM refund_payout_attempts WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE',
        attemptId,
        refundId,
      );
      const attempt = attempts[0];
      if (
        !attempt ||
        !['PENDING', 'UNKNOWN'].includes(attempt.status) ||
        attempt.payout_id !== null
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_NOT_ACTIVE' });
      }
      const verificationReference = input.verificationReference?.trim() || null;
      if (
        attempt.status === 'UNKNOWN' &&
        (!verificationReference || verificationReference.length > 180)
      ) {
        throw new ConflictException({
          code: 'REFUND_PAYOUT_UNKNOWN_REQUIRES_EXTERNAL_VERIFICATION',
        });
      }

      if (input.decision === 'FAILED') {
        if (
          input.amount !== undefined ||
          input.payoutReference !== undefined ||
          input.proofUploadIntentId !== undefined ||
          input.paidAt !== undefined
        ) {
          throw new BadRequestException({ code: 'REFUND_PAYOUT_FAILURE_PAYLOAD_INVALID' });
        }
        const failureCode = input.failureCode?.trim() ?? '';
        const failureReason = input.failureReason?.trim() ?? '';
        if (
          !/^[A-Z0-9._-]{2,80}$/.test(failureCode) ||
          failureReason.length < 8 ||
          failureReason.length > 240
        ) {
          throw new BadRequestException({ code: 'REFUND_PAYOUT_FAILURE_DETAILS_INVALID' });
        }
        const changed = await tx.$executeRawUnsafe(
          "UPDATE refund_payout_attempts SET status = 'FAILED', failure_code = $2, failure_reason = $3, external_reference = COALESCE($4::varchar, external_reference) WHERE id = $1::uuid AND status = $5::varchar",
          attemptId,
          failureCode,
          failureReason,
          verificationReference,
          attempt.status,
        );
        if (changed !== 1)
          throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_STATE_CONFLICT' });
        const restored = await tx.$executeRawUnsafe(
          "UPDATE refunds SET status = 'APPROVED' WHERE id = $1::uuid AND status = 'PROCESSING'",
          refundId,
        );
        if (restored !== 1) throw new ConflictException({ code: 'REFUND_STATE_CONFLICT' });
        const response = {
          refundId,
          attemptId,
          status: 'FAILED',
          failureCode,
          failureReason,
          retryAllowed: true,
        };
        await this.saveIdempotency(
          tx,
          'payment.refund.payout.complete',
          key,
          requestHash,
          attemptId,
          response,
        );
        await this.audit.record(tx, {
          actorType: 'HUMAN',
          actorUserId: actor,
          action: 'REFUND_PAYOUT_ATTEMPT_FAILED',
          entityType: 'REFUND_PAYOUT_ATTEMPT',
          entityId: attemptId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
          sourceIp: ctx.sourceIp,
          userAgent: ctx.userAgent,
          reason: failureReason,
          metadata: { refundId, failureCode, retryAllowed: true, verificationReference },
        });
        await this.outbox.enqueue(tx, {
          deduplicationKey: 'payment.refund.payout.attempt.failed:' + attemptId,
          eventType: 'payment.refund.payout.attempt.failed.v1',
          eventVersion: 1,
          aggregateType: 'REFUND',
          aggregateId: refundId,
          payload: { refundId, payoutAttemptId: attemptId, status: 'FAILED', retryAllowed: true },
        });
        return response;
      }

      if (input.failureCode !== undefined || input.failureReason !== undefined) {
        throw new BadRequestException({ code: 'REFUND_PAYOUT_SUCCESS_PAYLOAD_INVALID' });
      }
      const amount = amountMinor(input.amount ?? '');
      const approved = amountMinor(refund.approved_amount);
      const intended = amountMinor(attempt.intended_amount);
      const payoutReference = input.payoutReference?.trim() ?? '';
      const paidAt = input.paidAt ? new Date(input.paidAt) : new Date(Number.NaN);
      if (
        amount !== approved ||
        amount !== intended ||
        payoutReference.length < 2 ||
        payoutReference.length > 180 ||
        !Number.isFinite(paidAt.getTime()) ||
        paidAt.getTime() > Date.now() ||
        paidAt.getTime() < attempt.attempted_at.getTime()
      ) {
        throw new BadRequestException({ code: 'REFUND_PAYOUT_SUCCESS_DETAILS_INVALID' });
      }
      const uploadIntentId = input.proofUploadIntentId ?? '';
      if (!UUID.test(uploadIntentId))
        throw new BadRequestException({ code: 'REFUND_PAYOUT_PROOF_REQUIRED' });
      const intents = await tx.$queryRawUnsafe<UploadIntentRow[]>(
        "SELECT id, media_asset_id, status, purpose FROM media_asset_upload_intents WHERE id = $1::uuid AND refund_payout_attempt_id = $2::uuid AND purpose = 'REFUND_PROOF' FOR UPDATE",
        uploadIntentId,
        attemptId,
      );
      const intent = intents[0];
      if (!intent || intent.status !== 'UPLOADED')
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_NOT_UPLOADED' });
      const assets = await tx.$queryRawUnsafe<AssetRow[]>(
        'SELECT id, storage_key, storage_object_version, purpose, visibility, scan_status, storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at FROM media_assets WHERE id = $1::uuid FOR UPDATE',
        intent.media_asset_id,
      );
      const asset = assets[0];
      if (
        !asset ||
        asset.purpose !== 'REFUND_PROOF' ||
        asset.visibility !== 'RESTRICTED' ||
        asset.scan_status !== 'CLEAN' ||
        !asset.storage_object_version ||
        asset.storage_delete_reserved_at ||
        asset.storage_delete_started_at ||
        asset.storage_deleted_at
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_NOT_CLEAN_RESTRICTED' });
      }
      const payoutId = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO refund_payouts
          (id, refund_id, payout_sequence, amount, currency, payout_reference,
           proof_media_asset_id, paid_at, recorded_by_user_id, created_at)
         VALUES ($1::uuid, $2::uuid, 1, $3::numeric, $4, $5, $6::uuid,
                 $7::timestamptz, $8::uuid, clock_timestamp())`,
        payoutId,
        refundId,
        amountText(amount),
        refund.currency,
        payoutReference,
        asset.id,
        paidAt.toISOString(),
        actor,
      );
      const completed = await tx.$executeRawUnsafe(
        "UPDATE refund_payout_attempts SET status = 'SUCCEEDED', payout_id = $2::uuid, external_reference = COALESCE($4::varchar, external_reference) WHERE id = $1::uuid AND status = $3::varchar",
        attemptId,
        payoutId,
        attempt.status,
        verificationReference,
      );
      if (completed !== 1)
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      const paid = await tx.$executeRawUnsafe(
        "UPDATE refunds SET status = 'PAID' WHERE id = $1::uuid AND status = 'PROCESSING'",
        refundId,
      );
      if (paid !== 1) throw new ConflictException({ code: 'REFUND_STATE_CONFLICT' });
      if (refund.departure_cancellation_remedy_id) {
        const completedRemedy = await tx.$executeRawUnsafe(
          "UPDATE departure_cancellation_participant_remedies SET status = 'REFUNDED' " +
            "WHERE id = $1::uuid AND status = 'REFUND_REQUESTED'",
          refund.departure_cancellation_remedy_id,
        );
        if (completedRemedy !== 1)
          throw new ConflictException({
            code: 'DEPARTURE_CANCELLATION_REMEDY_REFUND_STATE_CONFLICT',
          });
        await tx.$executeRawUnsafe(
          "UPDATE departure_cancellation_events event SET status = 'RESOLVED' " +
            "WHERE event.status = 'OPEN' AND EXISTS (SELECT 1 FROM departure_cancellation_participant_remedies current_remedy " +
            'WHERE current_remedy.id = $1::uuid AND current_remedy.departure_cancellation_event_id = event.id) ' +
            "AND NOT EXISTS (SELECT 1 FROM departure_cancellation_participant_remedies remedy WHERE remedy.departure_cancellation_event_id = event.id AND remedy.status NOT IN ('RESCHEDULED', 'REFUNDED', 'NO_CASH', 'INELIGIBLE'))",
          refund.departure_cancellation_remedy_id,
        );
      }
      const claimed = await tx.$queryRawUnsafe<Array<{ status: string }>>(
        'SELECT status FROM media_asset_upload_intents WHERE id = $1::uuid FOR UPDATE',
        uploadIntentId,
      );
      if (claimed[0]?.status !== 'CLAIMED') {
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_CLAIM_FAILED' });
      }
      const response = {
        refundId,
        attemptId,
        payoutId,
        status: 'SUCCEEDED',
        amount: amountText(amount),
        currency: refund.currency.trim(),
        payoutReference,
        paidAt: paidAt.toISOString(),
        proofMediaAssetId: asset.id,
      };
      await this.saveIdempotency(
        tx,
        'payment.refund.payout.complete',
        key,
        requestHash,
        attemptId,
        response,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_SUCCEEDED',
        entityType: 'REFUND_PAYOUT',
        entityId: payoutId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Canonical Refund payout confirmed with restricted proof',
        metadata: {
          refundId,
          attemptId,
          amount: amountText(amount),
          currency: refund.currency.trim(),
          payoutReference,
          proofMediaAssetId: asset.id,
        },
      });
      await this.outbox.enqueue(tx, {
        deduplicationKey: 'payment.refund.payout.succeeded:' + refundId,
        eventType: 'payment.refund.payout.succeeded.v1',
        eventVersion: 1,
        aggregateType: 'REFUND',
        aggregateId: refundId,
        payload: {
          refundId,
          payoutId,
          payoutAttemptId: attemptId,
          amount: amountText(amount),
          currency: refund.currency.trim(),
          paidAt: paidAt.toISOString(),
        },
      });
      return response;
    });
  }

  async proof(
    refundId: string,
    payoutId: string,
    reasonInput: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    this.assertUuid(refundId, 'REFUND_ID_INVALID');
    this.assertUuid(payoutId, 'REFUND_PAYOUT_ID_INVALID');
    const reason = requiredReason(reasonInput, 'REFUND_PAYOUT_PROOF_REASON_INVALID');
    const source = await this.prisma.$transaction(async (tx) => {
      const refund = await this.lockRefund(tx, refundId);
      if (refund.status !== 'PAID')
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_UNAVAILABLE' });
      const rows = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          proof_media_asset_id: string;
          storage_key: string;
          storage_object_version: string | null;
          purpose: string;
          visibility: string;
          scan_status: string;
          storage_delete_reserved_at: Date | null;
          storage_delete_started_at: Date | null;
          storage_deleted_at: Date | null;
        }>
      >(
        `SELECT payout.id::text AS id, payout.proof_media_asset_id::text AS proof_media_asset_id,
                asset.storage_key, asset.storage_object_version, asset.purpose, asset.visibility, asset.scan_status,
                asset.storage_delete_reserved_at, asset.storage_delete_started_at, asset.storage_deleted_at
         FROM refund_payouts payout
         JOIN media_assets asset ON asset.id = payout.proof_media_asset_id
         WHERE payout.id = $1::uuid AND payout.refund_id = $2::uuid
         FOR UPDATE OF payout, asset`,
        payoutId,
        refundId,
      );
      const row = rows[0];
      if (
        !row ||
        row.purpose !== 'REFUND_PROOF' ||
        row.visibility !== 'RESTRICTED' ||
        row.scan_status !== 'CLEAN' ||
        !row.storage_object_version ||
        row.storage_delete_reserved_at ||
        row.storage_delete_started_at ||
        row.storage_deleted_at
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_UNAVAILABLE' });
      }
      return {
        mediaAssetId: row.proof_media_asset_id,
        storageKey: row.storage_key,
        objectVersion: row.storage_object_version,
      };
    });
    const target = await this.storage.createVersionedReadTarget({
      storageKey: source.storageKey,
      objectVersion: source.objectVersion,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    await this.prisma.$transaction(async (tx) => {
      const refund = await this.lockRefund(tx, refundId);
      const rows = await tx.$queryRawUnsafe<
        Array<{
          proof_media_asset_id: string;
          storage_key: string;
          storage_object_version: string | null;
          purpose: string;
          visibility: string;
          scan_status: string;
          storage_delete_reserved_at: Date | null;
          storage_delete_started_at: Date | null;
          storage_deleted_at: Date | null;
        }>
      >(
        `SELECT payout.proof_media_asset_id::text AS proof_media_asset_id,
                asset.storage_key, asset.storage_object_version, asset.purpose, asset.visibility, asset.scan_status,
                asset.storage_delete_reserved_at, asset.storage_delete_started_at, asset.storage_deleted_at
         FROM refund_payouts payout JOIN media_assets asset ON asset.id = payout.proof_media_asset_id
         WHERE payout.id = $1::uuid AND payout.refund_id = $2::uuid
         FOR UPDATE OF payout, asset`,
        payoutId,
        refundId,
      );
      if (
        refund.status !== 'PAID' ||
        !rows[0] ||
        rows[0].proof_media_asset_id !== source.mediaAssetId ||
        rows[0].storage_key !== source.storageKey ||
        rows[0].storage_object_version !== source.objectVersion ||
        rows[0].purpose !== 'REFUND_PROOF' ||
        rows[0].visibility !== 'RESTRICTED' ||
        rows[0].scan_status !== 'CLEAN' ||
        rows[0].storage_delete_reserved_at ||
        rows[0].storage_delete_started_at ||
        rows[0].storage_deleted_at
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_PROOF_CHANGED' });
      }
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_PROOF_READ',
        entityType: 'REFUND_PAYOUT',
        entityId: payoutId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: { refundId, proofMediaAssetId: source.mediaAssetId, purpose: 'REFUND_PROOF' },
      });
    });
    return { url: target.url, expiresAt: target.expiresAt, purpose: 'REFUND_PROOF' as const };
  }

  private async assertCustomerCancellationApproved(tx: Tx, refund: RefundRow): Promise<void> {
    if (refund.booking_cancellation_request_id === null) return;
    if (refund.booking_participant_id === null) {
      throw new ConflictException({ code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' });
    }
    const rows = await tx.$queryRawUnsafe<
      Array<{
        status: string;
        requested_by_type: string;
        scope_type: string;
        participant_id: string | null;
        participant_status: string;
      }>
    >(
      'SELECT cancellation.status, cancellation.requested_by_type, cancellation.scope_type, ' +
        'cancellation.participant_id::text AS participant_id, participant.status AS participant_status ' +
        'FROM booking_cancellation_requests cancellation ' +
        'JOIN booking_participants participant ON participant.id = $2::uuid AND participant.booking_id = cancellation.booking_id ' +
        'WHERE cancellation.id = $1::uuid AND cancellation.booking_id = $3::uuid ' +
        'FOR UPDATE OF cancellation, participant',
      refund.booking_cancellation_request_id,
      refund.booking_participant_id,
      refund.booking_id,
    );
    const cancellation = rows[0];
    if (
      !cancellation ||
      cancellation.status !== 'APPROVED' ||
      cancellation.requested_by_type !== 'CUSTOMER' ||
      cancellation.participant_status !== 'CANCELLED' ||
      !['BOOKING', 'PARTICIPANT'].includes(cancellation.scope_type) ||
      (cancellation.scope_type === 'PARTICIPANT' &&
        cancellation.participant_id !== refund.booking_participant_id)
    ) {
      throw new ConflictException({ code: 'REFUND_CANCELLATION_REQUEST_NOT_APPROVED' });
    }
  }

  private async lockRefund(tx: Tx, refundId: string): Promise<RefundRow> {
    const refs = await tx.$queryRawUnsafe<Array<{ booking_id: string }>>(
      'SELECT booking_id::text AS booking_id FROM refunds WHERE id = $1::uuid',
      refundId,
    );
    if (!refs[0]) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
    const bookings = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id::text AS id FROM bookings WHERE id = $1::uuid FOR UPDATE',
      refs[0].booking_id,
    );
    if (!bookings[0]) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND' });
    const rows = await tx.$queryRawUnsafe<RefundRow[]>(
      `SELECT refund.id::text AS id, refund.booking_id::text AS booking_id,
              booking.booking_reference, participant.participant_reference,
              refund.booking_participant_id::text AS booking_participant_id,
              refund.booking_cancellation_request_id::text AS booking_cancellation_request_id,
              refund.departure_cancellation_remedy_id::text AS departure_cancellation_remedy_id,
              refund.status, refund.requested_amount::text AS requested_amount,
              refund.approved_amount::text AS approved_amount, refund.currency
       FROM refunds refund
       JOIN bookings booking ON booking.id = refund.booking_id
       LEFT JOIN booking_participants participant ON participant.id = refund.booking_participant_id
       WHERE refund.id = $1::uuid AND refund.booking_id = $2::uuid
       FOR UPDATE OF refund`,
      refundId,
      bookings[0].id,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
    return rows[0];
  }

  private async readIdempotency(tx: Tx, scope: string, key: string, requestHash: string) {
    await tx.$queryRawUnsafe<Array<{ locked: number }>>(
      'SELECT 1::integer AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended($1, 0))) AS advisory_lock',
      scope + ':' + key,
    );
    const rows = await tx.$queryRawUnsafe<IdempotencyRow[]>(
      'SELECT request_hash, response_snapshot, expires_at FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope,
      key,
    );
    if (!rows[0]) return null;
    if (rows[0].request_hash !== requestHash)
      throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    if (rows[0].expires_at && rows[0].expires_at <= new Date())
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
    if (!rows[0].response_snapshot)
      throw new ConflictException({ code: 'IDEMPOTENCY_RESPONSE_UNAVAILABLE' });
    return rows[0].response_snapshot;
  }

  private async saveIdempotency(
    tx: Tx,
    scope: string,
    key: string,
    requestHash: string,
    responseReference: string,
    response: Record<string, unknown>,
  ) {
    await tx.$executeRawUnsafe(
      `INSERT INTO idempotency_records
        (scope, idempotency_key, request_hash, response_reference, response_snapshot, expires_at)
       VALUES ($1, $2, $3, $4::uuid, $5::jsonb, clock_timestamp() + INTERVAL '24 hours')`,
      scope,
      key,
      requestHash,
      responseReference,
      JSON.stringify(response),
    );
  }

  private assertUuid(value: string, code: string) {
    if (!UUID.test(value)) throw new BadRequestException({ code });
  }
}
