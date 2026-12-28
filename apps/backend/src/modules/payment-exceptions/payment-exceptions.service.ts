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
import { MediaRuntimeService } from '../media/media-runtime.service.js';

type Executor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe'>;
interface IdempotencyResult {
  recordId: string;
  replayReference: string | null;
}
interface ExceptionRow {
  id: string;
  booking_id: string | null;
  provider_code: string;
  provider_reference: string | null;
  provider_event_reference: string;
  payment_stage: string;
  expected_amount: string;
  received_amount: string;
  currency: string;
  provider_occurred_at: Date;
  received_at: Date;
  exception_code: string;
  status: string;
}
interface AttemptRow {
  id: string;
  payment_exception_id: string;
  attempt_number: number;
  intended_amount: string;
  currency: string;
  status: string;
  external_reference: string | null;
  successful_resolution_id: string | null;
  attempted_at?: Date | undefined;
}
interface UploadIntentRow {
  id: string;
  media_asset_id: string;
  purpose: string;
  status: string;
  expires_at: Date;
}
interface MediaAssetRow {
  id: string;
  purpose: string;
  visibility: string;
  scan_status: string;
}

function digest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}
function amountToCents(value: string): bigint {
  const normalized = value.trim();
  const match = /^(\d{1,12})(?:\.00)?$/.exec(normalized);
  if (!match) throw new BadRequestException({ code: 'INVALID_MONEY_AMOUNT' });
  return BigInt(match[1] ?? '0');
}
function centsToAmount(cents: bigint): string {
  return cents.toString();
}
function numericCents(value: string | number | bigint): bigint {
  const normalized = String(value);
  return amountToCents(normalized);
}
function requiredReason(value: string): string {
  const normalized = value.trim();
  if (normalized.length < 8 || normalized.length > 240) {
    throw new BadRequestException({ code: 'INVALID_REASON' });
  }
  return normalized;
}

@Injectable()
export class PaymentExceptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mediaRuntime: MediaRuntimeService,
  ) {}

  async list(
    filters: {
      status?: string | undefined;
      providerCode?: string | undefined;
      bookingId?: string | undefined;
      from?: string | undefined;
      to?: string | undefined;
      limit?: number | undefined;
      offset?: number | undefined;
    },
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const status = filters.status?.trim() || null;
    const provider = filters.providerCode?.trim() || null;
    const bookingId = filters.bookingId?.trim() || null;
    const from = filters.from ? new Date(filters.from) : null;
    const to = filters.to ? new Date(filters.to) : null;
    if (from && !Number.isFinite(from.getTime()))
      throw new BadRequestException({ code: 'INVALID_FROM_DATE' });
    if (to && !Number.isFinite(to.getTime()))
      throw new BadRequestException({ code: 'INVALID_TO_DATE' });
    const limit = Math.min(Math.max(Number.isInteger(filters.limit) ? filters.limit! : 50, 1), 100);
    const offset = Math.max(Number.isInteger(filters.offset) ? filters.offset! : 0, 0);
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, booking_id AS "bookingId", provider_code AS "providerCode",
                provider_reference AS "providerReference",
                provider_event_reference AS "providerEventReference",
                payment_stage AS "paymentStage", expected_amount::text AS "expectedAmount",
                received_amount::text AS "receivedAmount", currency, provider_occurred_at AS "providerOccurredAt",
                received_at AS "receivedAt", exception_code AS "exceptionCode", status
         FROM payment_exceptions
         WHERE ($1::varchar IS NULL OR status = $1)
           AND ($2::varchar IS NULL OR provider_code = $2)
           AND ($3::uuid IS NULL OR booking_id = $3::uuid)
           AND ($4::timestamptz IS NULL OR received_at >= $4)
           AND ($5::timestamptz IS NULL OR received_at < $5)
         ORDER BY received_at DESC, id
         LIMIT $6 OFFSET $7`,
        status,
        provider,
        bookingId,
        from,
        to,
        limit,
        offset,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_LIST_READ',
        entityType: 'PAYMENT_EXCEPTION_LIST_QUERY',
        entityId: randomUUID(),
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Read payment exception list',
        metadata: {
          status,
          providerCode: provider,
          bookingId,
          from: from?.toISOString() ?? null,
          to: to?.toISOString() ?? null,
          limit,
          offset,
          returnedCount: Array.isArray(rows) ? rows.length : 0,
        },
      });
      return rows;
    });
  }

  async detail(exceptionId: string, actor: string, ctx: AuditRequestContext) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<ExceptionRow[]>(
        `SELECT id, booking_id, provider_code, provider_reference, provider_event_reference,
                payment_stage, expected_amount::text AS expected_amount,
                received_amount::text AS received_amount, currency, provider_occurred_at,
                received_at, exception_code, status
         FROM payment_exceptions WHERE id = $1::uuid`,
        exceptionId,
      );
      const exception = rows[0];
      if (!exception) throw new NotFoundException({ code: 'PAYMENT_EXCEPTION_NOT_FOUND' });
      const [applications, attempts, resolutions] = await Promise.all([
        tx.$queryRawUnsafe(
          `SELECT id, payment_transaction_id AS "paymentTransactionId",
                  applied_amount::text AS "appliedAmount", currency, created_at AS "createdAt"
           FROM payment_exception_applications WHERE payment_exception_id = $1::uuid
           ORDER BY created_at, id`,
          exceptionId,
        ),
        tx.$queryRawUnsafe(
          `SELECT id, attempt_number AS "attemptNumber", intended_amount::text AS "intendedAmount",
                  currency, status, external_reference AS "externalReference",
                  failure_code AS "failureCode", failure_reason AS "failureReason",
                  attempted_at AS "attemptedAt"
           FROM payment_exception_return_payout_attempts WHERE payment_exception_id = $1::uuid
           ORDER BY attempt_number`,
          exceptionId,
        ),
        tx.$queryRawUnsafe(
          `SELECT id, payout_attempt_id AS "payoutAttemptId", resolution_code AS "resolutionCode",
                  resolved_amount::text AS "resolvedAmount", payout_reference AS "payoutReference",
                  proof_media_asset_id AS "proofMediaAssetId", reason,
                  resolved_by_user_id AS "resolvedByUserId", resolved_at AS "resolvedAt"
           FROM payment_exception_resolutions WHERE payment_exception_id = $1::uuid
           ORDER BY resolved_at, id`,
          exceptionId,
        ),
      ]);
      const result = {
        id: exception.id,
        bookingId: exception.booking_id,
        providerCode: exception.provider_code,
        providerReference: exception.provider_reference,
        providerEventReference: exception.provider_event_reference,
        paymentStage: exception.payment_stage,
        expectedAmount: exception.expected_amount,
        receivedAmount: exception.received_amount,
        currency: exception.currency,
        providerOccurredAt: exception.provider_occurred_at,
        receivedAt: exception.received_at,
        exceptionCode: exception.exception_code,
        status: exception.status,
        applications,
        returnPayoutAttempts: attempts,
        resolutions,
      };
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_DETAIL_READ',
        entityType: 'PAYMENT_EXCEPTION',
        entityId: exceptionId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Read payment exception detail',
        metadata: { status: exception.status, relatedRecordsRead: true },
      });
      return result;
    });
  }

  async createReturnAttemptProofUploadIntent(
    attemptId: string,
    input: {
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      checksumSha256: string;
    },
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const originalFilename = input.originalFilename.trim().replace(/[\\/\u0000-\u001f]/g, '_');
    if (
      !originalFilename ||
      originalFilename.length > 255 ||
      !['image/jpeg', 'image/png'].includes(input.mimeType) ||
      !Number.isInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > 10 * 1024 * 1024 ||
      !/^[a-f0-9]{64}$/i.test(input.checksumSha256)
    ) {
      throw new BadRequestException({ code: 'INVALID_RETURN_PAYOUT_PROOF_FILE_METADATA' });
    }

    const assetId = randomUUID();
    const intentId = randomUUID();
    const storageKey = `private/quarantine/refund_proof/${assetId}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await this.prisma.$transaction(async (tx) => {
      const lookups = await tx.$queryRawUnsafe<Array<{ payment_exception_id: string }>>(
        'SELECT payment_exception_id FROM payment_exception_return_payout_attempts WHERE id = $1::uuid',
        attemptId,
      );
      if (!lookups[0]) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      const exceptionId = lookups[0].payment_exception_id;
      const exception = await this.lockException(tx, exceptionId);
      if (!['OPEN', 'UNDER_REVIEW'].includes(exception.status)) {
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_NOT_RESOLVABLE' });
      }
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        `SELECT id, payment_exception_id, attempt_number, intended_amount::text AS intended_amount,
                currency, status, external_reference, successful_resolution_id
         FROM payment_exception_return_payout_attempts WHERE id = $1::uuid FOR UPDATE`,
        attemptId,
      );
      const attempt = attempts[0];
      if (!attempt || !['PENDING', 'UNKNOWN'].includes(attempt.status)) {
        throw new ConflictException({ code: 'RETURN_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      }
      const active = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM media_asset_upload_intents
         WHERE payment_exception_return_payout_attempt_id = $1::uuid
           AND status IN ('AUTHORIZED','UPLOADED')
         FOR UPDATE`,
        attemptId,
      );
      if (active.length)
        throw new ConflictException({ code: 'RETURN_PAYOUT_PROOF_UPLOAD_ALREADY_ACTIVE' });

      await tx.$executeRawUnsafe(
        `INSERT INTO media_assets
          (id, storage_key, original_filename, mime_type, size_bytes, checksum,
           purpose, visibility, scan_status, uploaded_by_user_id, created_at)
         VALUES ($1::uuid, $2, $3, $4, $5::bigint, $6, 'REFUND_PROOF', 'RESTRICTED',
                 'PENDING_SCAN', $7::uuid, NOW())`,
        assetId,
        storageKey,
        originalFilename,
        input.mimeType,
        input.sizeBytes,
        input.checksumSha256.toLowerCase(),
        actor,
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO outbox_messages (
           deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status
         ) VALUES (
           $1, 'media.asset.upload_authorized.v1', 1, 'MEDIA_ASSET', $2::uuid,
           jsonb_build_object('mediaAssetId', $2::text, 'uploadIntentId', $3::text), 'PENDING'
         )
         ON CONFLICT (deduplication_key) DO NOTHING`,
        'media.asset.upload_authorized:' + intentId,
        assetId,
        intentId,
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO media_asset_upload_intents
          (id, media_asset_id, purpose, payment_exception_return_payout_attempt_id,
           status, expires_at, created_by_user_id, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, 'REFUND_PROOF', $3::uuid, 'AUTHORIZED',
                 $4::timestamptz, $5::uuid, NOW(), NOW())`,
        intentId,
        assetId,
        attemptId,
        expiresAt.toISOString(),
        actor,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_RETURN_PAYOUT_PROOF_INTENT_CREATED',
        entityType: 'PAYMENT_EXCEPTION_RETURN_PAYOUT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Restricted return payout proof upload intent created',
        metadata: {
          paymentExceptionId: exceptionId,
          mediaAssetId: assetId,
          uploadIntentId: intentId,
        },
      });
    });

    const target = await this.mediaRuntime.issuePaymentExceptionReturnPayoutProofUploadTarget(
      {
        mediaAssetId: assetId,
        uploadIntentId: intentId,
        attemptId,
        storageKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256.toLowerCase(),
      },
      actor,
      ctx,
    );
    return {
      uploadIntentId: intentId,
      mediaAssetId: assetId,
      purpose: 'REFUND_PROOF',
      visibility: 'RESTRICTED',
      expiresAt: target.expiresAt,
      uploadUrl: target.url,
      uploadHeaders: target.headers,
    };
  }

  async completeReturnAttemptProofUpload(
    attemptId: string,
    uploadIntentId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const mediaAssetId = await this.prisma.$transaction(async (tx) => {
      const lookups = await tx.$queryRawUnsafe<Array<{ payment_exception_id: string }>>(
        'SELECT payment_exception_id FROM payment_exception_return_payout_attempts WHERE id = $1::uuid',
        attemptId,
      );
      if (!lookups[0]) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      const exceptionId = lookups[0].payment_exception_id;
      const exception = await this.lockException(tx, exceptionId);
      if (!['OPEN', 'UNDER_REVIEW'].includes(exception.status)) {
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_NOT_RESOLVABLE' });
      }
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        `SELECT id, payment_exception_id, attempt_number, intended_amount::text AS intended_amount,
                currency, status, external_reference, successful_resolution_id
         FROM payment_exception_return_payout_attempts WHERE id = $1::uuid FOR UPDATE`,
        attemptId,
      );
      if (!attempts[0] || !['PENDING', 'UNKNOWN'].includes(attempts[0].status)) {
        throw new ConflictException({ code: 'RETURN_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      }
      const intents = await tx.$queryRawUnsafe<Array<{ media_asset_id: string }>>(
        `SELECT media_asset_id FROM media_asset_upload_intents
         WHERE id = $1::uuid AND payment_exception_return_payout_attempt_id = $2::uuid
           AND purpose = 'REFUND_PROOF' FOR UPDATE`,
        uploadIntentId,
        attemptId,
      );
      if (!intents[0])
        throw new NotFoundException({ code: 'RETURN_PAYOUT_PROOF_INTENT_NOT_FOUND' });
      return intents[0].media_asset_id;
    });
    return this.mediaRuntime.completePaymentExceptionReturnPayoutProofUpload(
      mediaAssetId,
      attemptId,
      actor,
      ctx,
    );
  }

  async createReturnAttempt(
    exceptionId: string,
    intendedAmount: string,
    reason: string,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string; attemptNumber: number; status: 'PENDING' }> {
    const amount = amountToCents(intendedAmount);
    const why = requiredReason(reason);
    if (amount <= 0n) throw new BadRequestException({ code: 'INVALID_PAYOUT_AMOUNT' });
    const id = randomUUID();
    const canonical = { exceptionId, intendedAmount: centsToAmount(amount), reason: why };
    return this.prisma.$transaction(async (tx) => {
      const idem = await this.claim(
        tx,
        `payment.exception.return-attempt.create:${exceptionId}`,
        key,
        digest(canonical),
        id,
      );
      if (idem.replayReference) {
        const existing = await tx.$queryRawUnsafe<
          Array<{ attempt_number: number; status: string }>
        >(
          'SELECT attempt_number, status FROM payment_exception_return_payout_attempts WHERE id = $1::uuid',
          idem.replayReference,
        );
        if (!existing[0]) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return {
          id: idem.replayReference,
          attemptNumber: existing[0].attempt_number,
          status: 'PENDING',
        };
      }

      const exceptions = await tx.$queryRawUnsafe<ExceptionRow[]>(
        'SELECT id, booking_id, provider_code, provider_reference, provider_event_reference, payment_stage, expected_amount::text AS expected_amount, received_amount::text AS received_amount, currency, provider_occurred_at, received_at, exception_code, status FROM payment_exceptions WHERE id = $1::uuid FOR UPDATE',
        exceptionId,
      );
      const exception = exceptions[0];
      if (!exception) throw new NotFoundException({ code: 'PAYMENT_EXCEPTION_NOT_FOUND' });
      if (!['OPEN', 'UNDER_REVIEW'].includes(exception.status)) {
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_NOT_RESOLVABLE' });
      }
      const pending = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM payment_exception_return_payout_attempts
         WHERE payment_exception_id = $1::uuid AND status IN ('PENDING','UNKNOWN')
         LIMIT 1`,
        exceptionId,
      );
      if (pending.length)
        throw new ConflictException({ code: 'RETURN_PAYOUT_ATTEMPT_OUTCOME_UNRESOLVED' });

      const totals = await tx.$queryRawUnsafe<Array<{ applied: string; returned: string }>>(
        `SELECT
           COALESCE((SELECT SUM(applied_amount) FROM payment_exception_applications WHERE payment_exception_id = $1::uuid), 0)::text AS applied,
           COALESCE((SELECT SUM(resolved_amount) FROM payment_exception_resolutions
                     WHERE payment_exception_id = $1::uuid AND resolution_code = 'RETURN_FUNDS'), 0)::text AS returned`,
        exceptionId,
      );
      const available =
        numericCents(exception.received_amount) -
        numericCents(totals[0]?.applied ?? '0') -
        numericCents(totals[0]?.returned ?? '0');
      if (available <= 0n || amount > available) {
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_RETURN_AMOUNT_EXCEEDED' });
      }

      const seq = await tx.$queryRawUnsafe<Array<{ next_number: number }>>(
        'SELECT COALESCE(MAX(attempt_number), 0) + 1 AS next_number FROM payment_exception_return_payout_attempts WHERE payment_exception_id = $1::uuid',
        exceptionId,
      );
      const attemptNumber = seq[0]?.next_number ?? 1;
      await tx.$executeRawUnsafe(
        `INSERT INTO payment_exception_return_payout_attempts
          (id, payment_exception_id, attempt_number, intended_amount, currency, status, attempted_at, initiated_by_user_id)
         VALUES ($1::uuid, $2::uuid, $3, $4::numeric, $5, 'PENDING', NOW(), $6::uuid)`,
        id,
        exceptionId,
        attemptNumber,
        centsToAmount(amount),
        exception.currency,
        actor,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_RETURN_ATTEMPT_CREATED',
        entityType: 'PAYMENT_EXCEPTION_RETURN_PAYOUT_ATTEMPT',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: why,
        metadata: {
          paymentExceptionId: exceptionId,
          attemptNumber,
          intendedAmount: centsToAmount(amount),
          currency: exception.currency,
        },
      });
      return { id, attemptNumber, status: 'PENDING' };
    });
  }

  async markAttemptUnknown(
    attemptId: string,
    reason: string,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string; status: 'UNKNOWN' }> {
    const why = requiredReason(reason);
    return this.prisma.$transaction(async (tx) => {
      const lookup = await tx.$queryRawUnsafe<Array<{ payment_exception_id: string }>>(
        'SELECT payment_exception_id FROM payment_exception_return_payout_attempts WHERE id = $1::uuid',
        attemptId,
      );
      if (!lookup[0]) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      const exceptionId = lookup[0].payment_exception_id;
      const idem = await this.claim(
        tx,
        `payment.exception.return-attempt.unknown:${attemptId}`,
        key,
        digest({ attemptId, reason: why }),
        attemptId,
      );
      if (idem.replayReference) return { id: idem.replayReference, status: 'UNKNOWN' };
      await this.lockException(tx, exceptionId);
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id, payment_exception_id, attempt_number, intended_amount::text AS intended_amount, currency, status, external_reference, successful_resolution_id FROM payment_exception_return_payout_attempts WHERE id = $1::uuid FOR UPDATE',
        attemptId,
      );
      const attempt = attempts[0];
      if (!attempt) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      if (attempt.status !== 'PENDING')
        throw new ConflictException({ code: 'RETURN_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      await tx.$executeRawUnsafe(
        "UPDATE payment_exception_return_payout_attempts SET status = 'UNKNOWN' WHERE id = $1::uuid",
        attemptId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_RETURN_ATTEMPT_MARKED_UNKNOWN',
        entityType: 'PAYMENT_EXCEPTION_RETURN_PAYOUT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: why,
        metadata: { paymentExceptionId: exceptionId, attemptNumber: attempt.attempt_number },
      });
      return { id: attemptId, status: 'UNKNOWN' };
    });
  }

  async failAttempt(
    attemptId: string,
    failureCode: string,
    failureReason: string,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string; status: 'FAILED' }> {
    const code = failureCode.trim();
    const why = requiredReason(failureReason);
    if (!code || code.length > 80) throw new BadRequestException({ code: 'INVALID_FAILURE_CODE' });
    return this.prisma.$transaction(async (tx) => {
      const lookup = await tx.$queryRawUnsafe<Array<{ payment_exception_id: string }>>(
        'SELECT payment_exception_id FROM payment_exception_return_payout_attempts WHERE id = $1::uuid',
        attemptId,
      );
      if (!lookup[0]) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      const exceptionId = lookup[0].payment_exception_id;
      const idem = await this.claim(
        tx,
        `payment.exception.return-attempt.fail:${attemptId}`,
        key,
        digest({ attemptId, failureCode: code, failureReason: why }),
        attemptId,
      );
      if (idem.replayReference) return { id: idem.replayReference, status: 'FAILED' };
      const exception = await this.lockException(tx, exceptionId);
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id, payment_exception_id, attempt_number, intended_amount::text AS intended_amount, currency, status, external_reference, successful_resolution_id FROM payment_exception_return_payout_attempts WHERE id = $1::uuid FOR UPDATE',
        attemptId,
      );
      const attempt = attempts[0];
      if (!attempt) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      if (!['OPEN', 'UNDER_REVIEW'].includes(exception.status))
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_NOT_RESOLVABLE' });
      if (!['PENDING', 'UNKNOWN'].includes(attempt.status)) {
        throw new ConflictException({ code: 'RETURN_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      }
      await tx.$executeRawUnsafe(
        `UPDATE payment_exception_return_payout_attempts
         SET status = 'FAILED', failure_code = $2, failure_reason = $3
         WHERE id = $1::uuid`,
        attemptId,
        code,
        why,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_RETURN_ATTEMPT_FAILED',
        entityType: 'PAYMENT_EXCEPTION_RETURN_PAYOUT_ATTEMPT',
        entityId: attemptId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: why,
        metadata: {
          paymentExceptionId: exceptionId,
          attemptNumber: attempt.attempt_number,
          failureCode: code,
        },
      });
      return { id: attemptId, status: 'FAILED' };
    });
  }

  async succeedAttempt(
    attemptId: string,
    input: { payoutReference: string; uploadIntentId: string; paidAt: string; reason: string },
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string; resolutionId: string; status: 'SUCCEEDED' }> {
    const payoutReference = input.payoutReference.trim();
    const why = requiredReason(input.reason);
    const paidAt = new Date(input.paidAt);
    if (
      !payoutReference ||
      payoutReference.length > 180 ||
      !Number.isFinite(paidAt.getTime()) ||
      paidAt.getTime() > Date.now()
    ) {
      throw new BadRequestException({ code: 'INVALID_RETURN_PAYOUT_SUCCESS_FACTS' });
    }
    const resolutionId = randomUUID();
    const canonical = {
      attemptId,
      payoutReference,
      uploadIntentId: input.uploadIntentId,
      paidAt: paidAt.toISOString(),
      reason: why,
    };
    return this.prisma.$transaction(async (tx) => {
      const idem = await this.claim(
        tx,
        `payment.exception.return-attempt.succeed:${attemptId}`,
        key,
        digest(canonical),
        resolutionId,
      );
      if (idem.replayReference) {
        const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          'SELECT id FROM payment_exception_resolutions WHERE id = $1::uuid',
          idem.replayReference,
        );
        if (!rows[0]) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return { id: attemptId, resolutionId: rows[0].id, status: 'SUCCEEDED' };
      }
      const lookup = await tx.$queryRawUnsafe<Array<{ payment_exception_id: string }>>(
        'SELECT payment_exception_id FROM payment_exception_return_payout_attempts WHERE id = $1::uuid',
        attemptId,
      );
      if (!lookup[0]) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      const exceptionId = lookup[0].payment_exception_id;
      const exception = await this.lockException(tx, exceptionId);
      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        'SELECT id, payment_exception_id, attempt_number, intended_amount::text AS intended_amount, currency, status, external_reference, successful_resolution_id, attempted_at FROM payment_exception_return_payout_attempts WHERE id = $1::uuid FOR UPDATE',
        attemptId,
      );
      const attempt = attempts[0];
      if (!attempt) throw new NotFoundException({ code: 'RETURN_PAYOUT_ATTEMPT_NOT_FOUND' });
      if (!['OPEN', 'UNDER_REVIEW'].includes(exception.status))
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_NOT_RESOLVABLE' });
      if (!['PENDING', 'UNKNOWN'].includes(attempt.status)) {
        throw new ConflictException({ code: 'RETURN_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      }
      const totals = await tx.$queryRawUnsafe<Array<{ applied: string; returned: string }>>(
        `SELECT
           COALESCE((SELECT SUM(applied_amount) FROM payment_exception_applications WHERE payment_exception_id = $1::uuid), 0)::text AS applied,
           COALESCE((SELECT SUM(resolved_amount) FROM payment_exception_resolutions
                     WHERE payment_exception_id = $1::uuid AND resolution_code = 'RETURN_FUNDS'), 0)::text AS returned`,
        exceptionId,
      );
      const available =
        numericCents(exception.received_amount) -
        numericCents(totals[0]?.applied ?? '0') -
        numericCents(totals[0]?.returned ?? '0');
      const intended = numericCents(attempt.intended_amount);
      if (intended > available)
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_RETURN_AMOUNT_EXCEEDED' });
      if (attempt.attempted_at && paidAt.getTime() < attempt.attempted_at.getTime()) {
        throw new BadRequestException({ code: 'RETURN_PAYOUT_PAID_AT_BEFORE_ATTEMPT' });
      }

      const intents = await tx.$queryRawUnsafe<UploadIntentRow[]>(
        `SELECT id, media_asset_id, purpose, status, expires_at
         FROM media_asset_upload_intents
         WHERE id = $1::uuid AND payment_exception_return_payout_attempt_id = $2::uuid
         FOR UPDATE`,
        input.uploadIntentId,
        attemptId,
      );
      const intent = intents[0];
      if (!intent || intent.purpose !== 'REFUND_PROOF' || intent.status !== 'UPLOADED') {
        throw new ConflictException({ code: 'RETURN_PAYOUT_PROOF_INTENT_INVALID' });
      }
      const assets = await tx.$queryRawUnsafe<MediaAssetRow[]>(
        'SELECT id, purpose, visibility, scan_status FROM media_assets WHERE id = $1::uuid FOR UPDATE',
        intent.media_asset_id,
      );
      const asset = assets[0];
      if (
        !asset ||
        asset.purpose !== 'REFUND_PROOF' ||
        asset.visibility !== 'RESTRICTED' ||
        asset.scan_status !== 'CLEAN'
      ) {
        throw new ConflictException({ code: 'RETURN_PAYOUT_PROOF_ASSET_NOT_CLEAN_RESTRICTED' });
      }
      const claimed = await tx.$executeRawUnsafe(
        `UPDATE media_asset_upload_intents
         SET status = 'CLAIMED', claimed_at = NOW(), updated_at = NOW()
         WHERE id = $1::uuid AND status = 'UPLOADED'`,
        input.uploadIntentId,
      );
      if (claimed !== 1)
        throw new ConflictException({ code: 'RETURN_PAYOUT_PROOF_INTENT_ALREADY_CLAIMED' });

      await tx.$executeRawUnsafe(
        `INSERT INTO payment_exception_resolutions
          (id, payment_exception_id, payout_attempt_id, resolution_code, resolved_amount,
           payout_reference, proof_media_asset_id, reason, resolved_by_user_id,
           resolved_at, idempotency_record_id, created_at)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'RETURN_FUNDS', $4::numeric,
                 $5, $6::uuid, $7, $8::uuid, $9::timestamptz, $10::uuid, NOW())`,
        resolutionId,
        exceptionId,
        attemptId,
        centsToAmount(intended),
        payoutReference,
        asset.id,
        why,
        actor,
        paidAt.toISOString(),
        idem.recordId,
      );
      await tx.$executeRawUnsafe(
        `UPDATE payment_exception_return_payout_attempts
         SET status = 'SUCCEEDED', external_reference = $2, successful_resolution_id = $3::uuid
         WHERE id = $1::uuid`,
        attemptId,
        payoutReference,
        resolutionId,
      );
      const totalReturned = numericCents(totals[0]?.returned ?? '0') + intended;
      const totalApplied = numericCents(totals[0]?.applied ?? '0');
      const nextStatus =
        totalReturned + totalApplied >= numericCents(exception.received_amount)
          ? 'RETURNED'
          : 'UNDER_REVIEW';
      await tx.$executeRawUnsafe(
        'UPDATE payment_exceptions SET status = $2 WHERE id = $1::uuid',
        exceptionId,
        nextStatus,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_RETURN_FUNDS_FINALIZED',
        entityType: 'PAYMENT_EXCEPTION_RESOLUTION',
        entityId: resolutionId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: why,
        metadata: {
          paymentExceptionId: exceptionId,
          payoutAttemptId: attemptId,
          amount: centsToAmount(intended),
          currency: attempt.currency,
          payoutReference,
          proofMediaAssetId: asset.id,
          status: nextStatus,
        },
      });
      return { id: attemptId, resolutionId, status: 'SUCCEEDED' };
    });
  }

  async close(
    exceptionId: string,
    resolutionCode: 'CLOSE_DUPLICATE' | 'CLOSE_INVALID',
    reason: string,
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ): Promise<{ id: string; status: 'CLOSED' }> {
    const why = requiredReason(reason);
    const resolutionId = randomUUID();
    const canonical = { exceptionId, resolutionCode, reason: why };
    return this.prisma.$transaction(async (tx) => {
      const idem = await this.claim(
        tx,
        `payment.exception.close:${exceptionId}`,
        key,
        digest(canonical),
        resolutionId,
      );
      if (idem.replayReference) return { id: idem.replayReference, status: 'CLOSED' };
      const exception = await this.lockException(tx, exceptionId);
      if (!['OPEN', 'UNDER_REVIEW'].includes(exception.status)) {
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_NOT_CLOSABLE' });
      }
      const [applications, activeAttempts, priorResolutions] = await Promise.all([
        tx.$queryRawUnsafe<Array<{ count: bigint }>>(
          'SELECT count(*)::bigint AS count FROM payment_exception_applications WHERE payment_exception_id = $1::uuid',
          exceptionId,
        ),
        tx.$queryRawUnsafe<Array<{ count: bigint }>>(
          `SELECT count(*)::bigint AS count FROM payment_exception_return_payout_attempts
           WHERE payment_exception_id = $1::uuid AND status IN ('PENDING','UNKNOWN','SUCCEEDED')`,
          exceptionId,
        ),
        tx.$queryRawUnsafe<Array<{ count: bigint }>>(
          'SELECT count(*)::bigint AS count FROM payment_exception_resolutions WHERE payment_exception_id = $1::uuid',
          exceptionId,
        ),
      ]);
      if (
        Number(applications[0]?.count ?? 0) > 0 ||
        Number(activeAttempts[0]?.count ?? 0) > 0 ||
        Number(priorResolutions[0]?.count ?? 0) > 0
      ) {
        throw new ConflictException({ code: 'PAYMENT_EXCEPTION_ALREADY_DISPOSITIONED' });
      }
      const idemRecord = idem.recordId;
      await tx.$executeRawUnsafe(
        `INSERT INTO payment_exception_resolutions
          (id, payment_exception_id, resolution_code, resolved_amount, reason,
           resolved_by_user_id, resolved_at, idempotency_record_id, created_at)
         VALUES ($1::uuid, $2::uuid, $3, 0, $4, $5::uuid, NOW(), $6::uuid, NOW())`,
        resolutionId,
        exceptionId,
        resolutionCode,
        why,
        actor,
        idemRecord,
      );
      await tx.$executeRawUnsafe(
        "UPDATE payment_exceptions SET status = 'CLOSED' WHERE id = $1::uuid",
        exceptionId,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'PAYMENT_EXCEPTION_CLOSED',
        entityType: 'PAYMENT_EXCEPTION_RESOLUTION',
        entityId: resolutionId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: why,
        metadata: { paymentExceptionId: exceptionId, resolutionCode },
      });
      return { id: resolutionId, status: 'CLOSED' };
    });
  }

  private async lockException(tx: Executor, id: string): Promise<ExceptionRow> {
    const rows = await tx.$queryRawUnsafe<ExceptionRow[]>(
      `SELECT id, booking_id, provider_code, provider_reference, provider_event_reference,
              payment_stage, expected_amount::text AS expected_amount,
              received_amount::text AS received_amount, currency, provider_occurred_at,
              received_at, exception_code, status
       FROM payment_exceptions WHERE id = $1::uuid FOR UPDATE`,
      id,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'PAYMENT_EXCEPTION_NOT_FOUND' });
    return rows[0];
  }

  private async claim(
    tx: Executor,
    scope: string,
    rawKey: string | undefined,
    requestHash: string,
    responseReference: string,
  ): Promise<IdempotencyResult> {
    const key = rawKey?.trim();
    if (!key || key.length > 200)
      throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
    const id = randomUUID();
    const inserted = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference, created_at)
       VALUES ($1::uuid, $2, $3, $4, $5::uuid, NOW())
       ON CONFLICT (scope, idempotency_key) DO NOTHING RETURNING id`,
      id,
      scope,
      key,
      requestHash,
      responseReference,
    );
    if (inserted[0]) return { recordId: id, replayReference: null };
    const existing = await tx.$queryRawUnsafe<
      Array<{ id: string; request_hash: string; response_reference: string }>
    >(
      'SELECT id, request_hash, response_reference FROM idempotency_records WHERE scope = $1 AND idempotency_key = $2 FOR UPDATE',
      scope,
      key,
    );
    if (!existing[0] || existing[0].request_hash !== requestHash) {
      throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
    }
    return { recordId: existing[0].id, replayReference: existing[0].response_reference };
  }
}
