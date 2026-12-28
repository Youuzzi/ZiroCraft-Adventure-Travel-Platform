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
import { MediaStorageGateway } from '../media/media-storage.gateway.js';
import { MediaRuntimeService } from '../media/media-runtime.service.js';

type Executor = Pick<PrismaService, '$queryRawUnsafe' | '$executeRawUnsafe' | '$executeRaw'>;
interface IdempotencyRow {
  id: string;
  request_hash: string;
  response_reference: string;
}
interface RefundRow {
  id: string;
  status: string;
  currency: string;
  approved_amount: string | null;
}
interface AttemptRow {
  id: string;
  refund_id: string;
  intended_amount: string;
  currency: string;
  status: string;
  payout_id: string | null;
  external_reference: string;
}
interface ExceptionRow {
  id: string;
  refund_id: string;
  payout_attempt_id: string;
  external_provider: string;
  settlement_account_reference: string;
  external_transfer_reference: string;
  amount: string;
  currency: string;
  transferred_at: Date;
  proof_media_asset_id: string | null;
  status: string;
  reason: string;
  recorded_by_user_id: string;
  verified_by_user_id: string | null;
  verified_at: Date | null;
  created_at: Date;
}
interface IntentRow {
  id: string;
  media_asset_id: string;
  purpose: string;
  status: string;
  expires_at: Date;
}
interface AssetRow {
  id: string;
  storage_key: string;
  purpose: string;
  visibility: string;
  scan_status: string;
}

function digest(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'null')
    .digest('hex');
}
function normalizeReason(value: string | undefined): string {
  const reason = value?.trim() ?? '';
  if (reason.length < 8 || reason.length > 240)
    throw new BadRequestException({ code: 'INVALID_REASON' });
  return reason;
}
function amountToCents(value: string): bigint {
  const match = /^(\d{1,12})(?:\.00)?$/.exec(value.trim());
  if (!match) throw new BadRequestException({ code: 'INVALID_MONEY_AMOUNT' });
  return BigInt(match[1] ?? '0');
}
function centsToAmount(value: bigint): string {
  return value.toString();
}

@Injectable()
export class RefundPayoutExceptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: MediaStorageGateway,
    private readonly mediaRuntime: MediaRuntimeService,
  ) {}

  async list(refundId: string, limit = 50, offset = 0, actor: string, ctx: AuditRequestContext) {
    const safeLimit = Math.min(Math.max(Number.isInteger(limit) ? limit : 50, 1), 100);
    const safeOffset = Math.max(Number.isInteger(offset) ? offset : 0, 0);
    return this.prisma.$transaction(async (tx) => {
      const refunds = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT id FROM refunds WHERE id = $1::uuid',
        refundId,
      );
      if (!refunds[0]) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, refund_id AS "refundId", payout_attempt_id AS "payoutAttemptId",
                external_provider AS "externalProvider",
                ('****' || RIGHT(settlement_account_reference, 4)) AS "settlementAccountReference",
                ('****' || RIGHT(external_transfer_reference, 4)) AS "externalTransferReference",
                amount::text AS amount, currency, transferred_at AS "transferredAt",
                proof_media_asset_id AS "proofMediaAssetId", status, reason,
                recorded_by_user_id AS "recordedByUserId",
                verified_by_user_id AS "verifiedByUserId", verified_at AS "verifiedAt",
                created_at AS "createdAt"
         FROM refund_payout_exceptions WHERE refund_id = $1::uuid
         ORDER BY created_at DESC, id LIMIT $2 OFFSET $3`,
        refundId,
        safeLimit,
        safeOffset,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_EXCEPTION_LIST_READ',
        entityType: 'REFUND',
        entityId: refundId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Read masked refund payout exception metadata',
        metadata: {
          limit: safeLimit,
          offset: safeOffset,
          returnedCount: Array.isArray(rows) ? rows.length : 0,
          masked: true,
        },
      });
      return rows;
    });
  }

  async create(
    refundId: string,
    input: {
      payoutAttemptId: string;
      externalProvider: string;
      settlementAccountReference: string;
      externalTransferReference: string;
      amount: string;
      transferredAt: string;
      reason: string;
    },
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const reason = normalizeReason(input.reason);
    const externalProvider = input.externalProvider.trim().toUpperCase();
    const settlementAccountReference = input.settlementAccountReference.trim();
    const externalTransferReference = input.externalTransferReference.trim();
    const amount = amountToCents(input.amount);
    const currency = 'IDR';
    const transferredAt = new Date(input.transferredAt);
    if (
      !externalProvider ||
      externalProvider.length > 80 ||
      !/^[A-Z0-9._-]+$/.test(externalProvider) ||
      settlementAccountReference.length < 2 ||
      settlementAccountReference.length > 180 ||
      externalTransferReference.length < 2 ||
      externalTransferReference.length > 180 ||
      amount <= 0n ||
      !Number.isFinite(transferredAt.getTime()) ||
      transferredAt.getTime() > Date.now()
    ) {
      throw new BadRequestException({ code: 'INVALID_REFUND_PAYOUT_EXCEPTION_FACTS' });
    }
    const id = randomUUID();
    const canonical = {
      refundId,
      payoutAttemptId: input.payoutAttemptId,
      externalProvider,
      settlementAccountReference,
      externalTransferReference,
      amount: centsToAmount(amount),
      currency,
      transferredAt: transferredAt.toISOString(),
      reason,
    };

    return this.prisma.$transaction(async (tx) => {
      const idem = await this.claim(
        tx,
        `payment.refund.payout.exception.create:${refundId}`,
        key,
        digest(canonical),
        id,
      );
      if (idem.replayReference) {
        const replay = await tx.$queryRawUnsafe<ExceptionRow[]>(
          'SELECT * FROM refund_payout_exceptions WHERE id = $1::uuid',
          idem.replayReference,
        );
        if (!replay[0]) throw new ConflictException({ code: 'IDEMPOTENCY_REFERENCE_MISSING' });
        return this.toResponse(replay[0]);
      }

      const refunds = await tx.$queryRawUnsafe<RefundRow[]>(
        'SELECT id, status, currency, approved_amount::text AS approved_amount FROM refunds WHERE id = $1::uuid FOR UPDATE',
        refundId,
      );
      const refund = refunds[0];
      if (!refund) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
      if (refund.status !== 'PAID') throw new ConflictException({ code: 'REFUND_NOT_PAID' });

      const payouts = await tx.$queryRawUnsafe<
        Array<{ id: string; amount: string; currency: string; paid_at: Date }>
      >(
        'SELECT id, amount::text AS amount, currency, paid_at FROM refund_payouts WHERE refund_id = $1::uuid FOR UPDATE',
        refundId,
      );
      const canonicalPayout = payouts[0];
      if (
        payouts.length !== 1 ||
        !canonicalPayout ||
        canonicalPayout.currency !== refund.currency ||
        (refund.approved_amount !== null &&
          amountToCents(canonicalPayout.amount) !== amountToCents(refund.approved_amount)) ||
        transferredAt.getTime() <= canonicalPayout.paid_at.getTime()
      ) {
        throw new ConflictException({ code: 'CANONICAL_REFUND_PAYOUT_INVALID' });
      }

      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        `SELECT id, refund_id, intended_amount::text AS intended_amount, currency, status, payout_id, external_reference
         FROM refund_payout_attempts WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE`,
        input.payoutAttemptId,
        refundId,
      );
      const attempt = attempts[0];
      if (!attempt) throw new NotFoundException({ code: 'REFUND_PAYOUT_ATTEMPT_NOT_FOUND' });
      if (
        attempt.status !== 'UNKNOWN' ||
        attempt.payout_id !== null ||
        attempt.currency !== refund.currency ||
        attempt.currency !== currency
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_NOT_DUPLICATE_CANDIDATE' });
      }

      await tx.$executeRawUnsafe(
        `INSERT INTO refund_payout_exceptions
          (id, refund_id, payout_attempt_id, external_provider, settlement_account_reference,
           external_transfer_reference, amount, currency, transferred_at, status, reason,
           recorded_by_user_id, created_at)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::numeric, $8, $9::timestamptz,
                 'PENDING_REVIEW', $10, $11::uuid, NOW())`,
        id,
        refundId,
        input.payoutAttemptId,
        externalProvider,
        settlementAccountReference,
        externalTransferReference,
        centsToAmount(amount),
        currency,
        transferredAt.toISOString(),
        reason,
        actor,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_EXCEPTION_RECORDED',
        entityType: 'REFUND_PAYOUT_EXCEPTION',
        entityId: id,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: {
          refundId,
          payoutAttemptId: input.payoutAttemptId,
          externalProvider,
          externalTransferReference,
          amount: centsToAmount(amount),
          currency,
          status: 'PENDING_REVIEW',
        },
      });
      return {
        id,
        refundId,
        payoutAttemptId: input.payoutAttemptId,
        status: 'PENDING_REVIEW' as const,
      };
    });
  }

  async createProofUploadIntent(
    refundId: string,
    exceptionId: string,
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
    const allowedTypes = new Set(['image/jpeg', 'image/png']);
    if (
      !originalFilename ||
      originalFilename.length > 255 ||
      !allowedTypes.has(input.mimeType) ||
      !Number.isInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > 10 * 1024 * 1024 ||
      !/^[a-f0-9]{64}$/i.test(input.checksumSha256)
    ) {
      throw new BadRequestException({ code: 'INVALID_REFUND_PROOF_FILE_METADATA' });
    }

    const assetId = randomUUID();
    const intentId = randomUUID();
    const storageKey = `private/quarantine/refund_proof/${assetId}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await this.prisma.$transaction(async (tx) => {
      await this.lockRefundAndException(tx, refundId, exceptionId);
      const rows = await tx.$queryRawUnsafe<ExceptionRow[]>(
        'SELECT * FROM refund_payout_exceptions WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE',
        exceptionId,
        refundId,
      );
      if (
        !rows[0] ||
        rows[0].status !== 'PENDING_REVIEW' ||
        rows[0].proof_media_asset_id !== null
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_NOT_PENDING_REVIEW' });
      }
      const active = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM media_asset_upload_intents
         WHERE refund_payout_exception_id = $1::uuid AND status IN ('AUTHORIZED','UPLOADED')
         FOR UPDATE`,
        exceptionId,
      );
      if (active.length)
        throw new ConflictException({ code: 'REFUND_PROOF_UPLOAD_ALREADY_ACTIVE' });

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
          (id, media_asset_id, purpose, refund_payout_exception_id, status, expires_at,
           created_by_user_id, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, 'REFUND_PROOF', $3::uuid, 'AUTHORIZED',
                 $4::timestamptz, $5::uuid, NOW(), NOW())`,
        intentId,
        assetId,
        exceptionId,
        expiresAt.toISOString(),
        actor,
      );
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_EXCEPTION_PROOF_INTENT_CREATED',
        entityType: 'REFUND_PAYOUT_EXCEPTION',
        entityId: exceptionId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason: 'Private refund transfer proof upload intent created',
        metadata: { mediaAssetId: assetId, uploadIntentId: intentId, purpose: 'REFUND_PROOF' },
      });
    });

    const target = await this.mediaRuntime.issueRefundPayoutExceptionProofUploadTarget(
      {
        mediaAssetId: assetId,
        uploadIntentId: intentId,
        exceptionId,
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

  async completeProofUpload(
    refundId: string,
    exceptionId: string,
    uploadIntentId: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const mediaAssetId = await this.prisma.$transaction(async (tx) => {
      await this.lockRefundAndException(tx, refundId, exceptionId);
      const exceptions = await tx.$queryRawUnsafe<
        Array<{ id: string; status: string; proof_media_asset_id: string | null }>
      >(
        'SELECT id, status, proof_media_asset_id FROM refund_payout_exceptions WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE',
        exceptionId,
        refundId,
      );
      const exception = exceptions[0];
      if (
        !exception ||
        exception.status !== 'PENDING_REVIEW' ||
        exception.proof_media_asset_id !== null
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_NOT_PENDING_REVIEW' });
      }
      const intents = await tx.$queryRawUnsafe<Array<{ media_asset_id: string }>>(
        `SELECT media_asset_id FROM media_asset_upload_intents
         WHERE id = $1::uuid AND refund_payout_exception_id = $2::uuid
           AND purpose = 'REFUND_PROOF' FOR UPDATE`,
        uploadIntentId,
        exceptionId,
      );
      if (!intents[0])
        throw new NotFoundException({ code: 'REFUND_PAYOUT_EXCEPTION_PROOF_INTENT_NOT_FOUND' });
      return intents[0].media_asset_id;
    });
    return this.mediaRuntime.completeRefundPayoutExceptionProofUpload(
      mediaAssetId,
      exceptionId,
      actor,
      ctx,
    );
  }

  async decide(
    refundId: string,
    exceptionId: string,
    decision: 'VERIFIED' | 'REJECTED',
    input: { proofUploadIntentId: string; verificationReference?: string; reason: string },
    key: string | undefined,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const reason = normalizeReason(input.reason);
    const verificationReference = input.verificationReference?.trim() ?? null;
    if (decision === 'VERIFIED' && (!verificationReference || verificationReference.length > 180)) {
      throw new BadRequestException({ code: 'INVALID_VERIFICATION_REFERENCE' });
    }
    const responseRef = exceptionId;
    const canonical = {
      refundId,
      exceptionId,
      decision,
      proofUploadIntentId: input.proofUploadIntentId,
      verificationReference,
      reason,
    };

    return this.prisma.$transaction(async (tx) => {
      const idem = await this.claim(
        tx,
        `payment.refund.payout.exception.${decision.toLowerCase()}:${exceptionId}`,
        key,
        digest(canonical),
        responseRef,
      );
      if (idem.replayReference) return this.getOne(tx, refundId, idem.replayReference);

      const exceptionLookup = await tx.$queryRawUnsafe<Array<{ payout_attempt_id: string }>>(
        'SELECT payout_attempt_id FROM refund_payout_exceptions WHERE id = $1::uuid AND refund_id = $2::uuid',
        exceptionId,
        refundId,
      );
      if (!exceptionLookup[0])
        throw new NotFoundException({ code: 'REFUND_PAYOUT_EXCEPTION_NOT_FOUND' });

      const refunds = await tx.$queryRawUnsafe<RefundRow[]>(
        'SELECT id, status, currency, approved_amount::text AS approved_amount FROM refunds WHERE id = $1::uuid FOR UPDATE',
        refundId,
      );
      if (!refunds[0]) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
      if (refunds[0].status !== 'PAID') throw new ConflictException({ code: 'REFUND_NOT_PAID' });

      const attempts = await tx.$queryRawUnsafe<AttemptRow[]>(
        `SELECT id, refund_id, intended_amount::text AS intended_amount, currency, status, payout_id, external_reference
         FROM refund_payout_attempts WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE`,
        exceptionLookup[0].payout_attempt_id,
        refundId,
      );
      const attempt = attempts[0];
      if (!attempt || attempt.status !== 'UNKNOWN' || attempt.payout_id !== null) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_ATTEMPT_STATE_CONFLICT' });
      }

      const exceptions = await tx.$queryRawUnsafe<ExceptionRow[]>(
        'SELECT * FROM refund_payout_exceptions WHERE id = $1::uuid AND refund_id = $2::uuid FOR UPDATE',
        exceptionId,
        refundId,
      );
      const exception = exceptions[0];
      if (
        !exception ||
        exception.status !== 'PENDING_REVIEW' ||
        exception.proof_media_asset_id !== null
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_NOT_PENDING_REVIEW' });
      }

      const intents = await tx.$queryRawUnsafe<IntentRow[]>(
        `SELECT id, media_asset_id, purpose, status, expires_at
         FROM media_asset_upload_intents
         WHERE id = $1::uuid AND refund_payout_exception_id = $2::uuid
           AND purpose = 'REFUND_PROOF'
         FOR UPDATE`,
        input.proofUploadIntentId,
        exceptionId,
      );
      const intent = intents[0];
      if (!intent || intent.status !== 'UPLOADED') {
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_PROOF_NOT_UPLOADED' });
      }
      const assets = await tx.$queryRawUnsafe<AssetRow[]>(
        'SELECT id, storage_key, purpose, visibility, scan_status FROM media_assets WHERE id = $1::uuid FOR UPDATE',
        intent.media_asset_id,
      );
      const asset = assets[0];
      if (
        !asset ||
        asset.purpose !== 'REFUND_PROOF' ||
        asset.visibility !== 'RESTRICTED' ||
        asset.scan_status !== 'CLEAN'
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_PROOF_NOT_CLEAN_RESTRICTED' });
      }

      const claimed = await tx.$executeRawUnsafe(
        `UPDATE media_asset_upload_intents SET status = 'CLAIMED', claimed_at = NOW(), updated_at = NOW()
         WHERE id = $1::uuid AND status = 'UPLOADED'`,
        intent.id,
      );
      if (claimed !== 1)
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_PROOF_ALREADY_CLAIMED' });

      await tx.$executeRawUnsafe(
        `UPDATE refund_payout_exceptions
         SET status = $2, proof_media_asset_id = $3::uuid, verified_by_user_id = $4::uuid, verified_at = NOW()
         WHERE id = $1::uuid AND status = 'PENDING_REVIEW'`,
        exceptionId,
        decision,
        asset.id,
        actor,
      );
      if (decision === 'VERIFIED') {
        await tx.$executeRawUnsafe(
          `UPDATE refund_payout_attempts
           SET status = 'EXTERNAL_DUPLICATE', external_reference = $2
           WHERE id = $1::uuid AND status = 'UNKNOWN'`,
          attempt.id,
          exception.external_transfer_reference,
        );
      } else {
        await tx.$executeRawUnsafe(
          `UPDATE refund_payout_attempts
           SET status = 'FAILED', failure_code = 'EXTERNAL_DUPLICATE_NOT_CONFIRMED', failure_reason = $2
           WHERE id = $1::uuid AND status = 'UNKNOWN'`,
          attempt.id,
          reason,
        );
      }

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action:
          decision === 'VERIFIED'
            ? 'REFUND_PAYOUT_EXCEPTION_VERIFIED'
            : 'REFUND_PAYOUT_EXCEPTION_REJECTED',
        entityType: 'REFUND_PAYOUT_EXCEPTION',
        entityId: exceptionId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        reason,
        metadata: {
          refundId,
          payoutAttemptId: attempt.id,
          proofMediaAssetId: asset.id,
          externalTransferReference: exception.external_transfer_reference,
          verificationReference,
          decision,
          amount: exception.amount,
          currency: exception.currency,
        },
      });
      return this.getOne(tx, refundId, exceptionId);
    });
  }

  async proof(
    refundId: string,
    exceptionId: string,
    reasonInput: string,
    actor: string,
    ctx: AuditRequestContext,
  ) {
    const reason = normalizeReason(reasonInput);
    const source = await this.prisma.$transaction(async (tx) => {
      await this.lockRefundAndException(tx, refundId, exceptionId);
      const rows = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          status: string;
          proof_media_asset_id: string | null;
          storage_key: string | null;
          storage_object_version: string | null;
          purpose: string;
          visibility: string;
          scan_status: string;
        }>
      >(
        `SELECT e.id, e.status, e.proof_media_asset_id, m.storage_key, m.storage_object_version,
                m.purpose, m.visibility, m.scan_status
         FROM refund_payout_exceptions e
         JOIN media_assets m ON m.id = e.proof_media_asset_id
         WHERE e.id = $1::uuid AND e.refund_id = $2::uuid FOR UPDATE OF e, m`,
        exceptionId,
        refundId,
      );
      const row = rows[0];
      if (
        !row ||
        !['VERIFIED', 'REJECTED'].includes(row.status) ||
        !row.proof_media_asset_id ||
        !row.storage_key ||
        !row.storage_object_version ||
        row.purpose !== 'REFUND_PROOF' ||
        row.visibility !== 'RESTRICTED' ||
        row.scan_status !== 'CLEAN'
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_PROOF_UNAVAILABLE' });
      }
      return {
        storageKey: row.storage_key,
        objectVersion: row.storage_object_version,
        mediaAssetId: row.proof_media_asset_id,
      };
    });

    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    const target = await this.storage.createVersionedReadTarget({
      storageKey: source.storageKey,
      objectVersion: source.objectVersion,
      expiresAt,
    });

    await this.prisma.$transaction(async (tx) => {
      await this.lockRefundAndException(tx, refundId, exceptionId);
      const rows = await tx.$queryRawUnsafe<
        Array<{
          status: string;
          proof_media_asset_id: string | null;
          storage_key: string;
          storage_object_version: string | null;
        }>
      >(
        `SELECT e.status, e.proof_media_asset_id, m.storage_key, m.storage_object_version
         FROM refund_payout_exceptions e
         JOIN media_assets m ON m.id = e.proof_media_asset_id
         WHERE e.id = $1::uuid AND e.refund_id = $2::uuid FOR UPDATE OF e, m`,
        exceptionId,
        refundId,
      );
      const row = rows[0];
      if (
        !row ||
        !['VERIFIED', 'REJECTED'].includes(row.status) ||
        row.proof_media_asset_id !== source.mediaAssetId ||
        row.storage_key !== source.storageKey ||
        row.storage_object_version !== source.objectVersion
      ) {
        throw new ConflictException({ code: 'REFUND_PAYOUT_EXCEPTION_PROOF_CHANGED' });
      }
      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'REFUND_PAYOUT_EXCEPTION_PROOF_READ',
        entityType: 'REFUND_PAYOUT_EXCEPTION',
        entityId: exceptionId,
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

  private async lockRefundAndException(
    tx: Executor,
    refundId: string,
    exceptionId: string,
  ): Promise<void> {
    const refunds = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id FROM refunds WHERE id = $1::uuid FOR UPDATE',
      refundId,
    );
    if (!refunds[0]) throw new NotFoundException({ code: 'REFUND_NOT_FOUND' });
    const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id FROM refund_payout_exceptions WHERE id = $1::uuid AND refund_id = $2::uuid',
      exceptionId,
      refundId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'REFUND_PAYOUT_EXCEPTION_NOT_FOUND' });
  }

  private async getOne(tx: Executor, refundId: string, exceptionId: string) {
    const rows = await tx.$queryRawUnsafe<ExceptionRow[]>(
      'SELECT * FROM refund_payout_exceptions WHERE id = $1::uuid AND refund_id = $2::uuid',
      exceptionId,
      refundId,
    );
    if (!rows[0]) throw new NotFoundException({ code: 'REFUND_PAYOUT_EXCEPTION_NOT_FOUND' });
    return this.toResponse(rows[0]);
  }

  private toResponse(row: ExceptionRow) {
    return {
      id: row.id,
      refundId: row.refund_id,
      payoutAttemptId: row.payout_attempt_id,
      externalProvider: row.external_provider,
      settlementAccountReference: row.settlement_account_reference,
      externalTransferReference: row.external_transfer_reference,
      amount: row.amount,
      currency: row.currency,
      transferredAt: row.transferred_at,
      proofMediaAssetId: row.proof_media_asset_id,
      status: row.status,
      reason: row.reason,
      recordedByUserId: row.recorded_by_user_id,
      verifiedByUserId: row.verified_by_user_id,
      verifiedAt: row.verified_at,
      createdAt: row.created_at,
    };
  }

  private async claim(
    tx: Executor,
    scope: string,
    keyInput: string | undefined,
    requestHash: string,
    responseReference: string,
  ): Promise<{ recordId: string; replayReference: string | null }> {
    const key = keyInput?.trim();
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
    const existing = await tx.$queryRawUnsafe<IdempotencyRow[]>(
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
