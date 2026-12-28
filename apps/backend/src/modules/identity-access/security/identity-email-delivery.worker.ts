import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createDecipheriv, createHash, randomUUID } from 'node:crypto';
import { isRuntimeMaintenanceActive, PrismaService } from '@zirocraft/database';
import type { IdentityDeliveryEnvelope } from './identity-delivery-envelope.js';

interface ClaimedDelivery {
  id: string;
  aggregate_id: string;
  event_type: string;
  payload: unknown;
  attempt_count: number;
}
interface DecryptedDelivery {
  recipient: string;
  template: 'IDENTITY_INVITATION' | 'PASSWORD_RESET';
  token: string;
  expiresAt: string;
}

function decryptEnvelope(value: unknown): DecryptedDelivery {
  if (!value || typeof value !== 'object') throw new Error('INVALID_ENVELOPE');
  const envelope = value as IdentityDeliveryEnvelope;
  if (
    envelope.version !== 1 ||
    envelope.algorithm !== 'A256GCM' ||
    typeof envelope.keyId !== 'string' ||
    typeof envelope.nonce !== 'string' ||
    typeof envelope.ciphertext !== 'string' ||
    typeof envelope.tag !== 'string' ||
    typeof envelope.expiresAt !== 'string'
  )
    throw new Error('INVALID_ENVELOPE');

  if (envelope.keyId !== 'v1' && envelope.keyId !== 'v2')
    throw new Error('DELIVERY_KEY_ID_MISMATCH');
  const encodedKey =
    process.env[`IDENTITY_DELIVERY_ENCRYPTION_KEY_${envelope.keyId.toUpperCase()}`];
  if (!encodedKey) throw new Error('DELIVERY_KEY_MISSING');
  const key = Buffer.from(encodedKey, 'base64');
  const nonce = Buffer.from(envelope.nonce, 'base64url');
  const tag = Buffer.from(envelope.tag, 'base64url');
  if (key.length !== 32 || nonce.length !== 12 || tag.length !== 16)
    throw new Error('DELIVERY_KEY_OR_ENVELOPE_INVALID');

  const decipher = createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
  const payload = JSON.parse(plaintext) as DecryptedDelivery;
  if (
    !payload.recipient ||
    !['IDENTITY_INVITATION', 'PASSWORD_RESET'].includes(payload.template) ||
    !payload.token ||
    !payload.expiresAt ||
    Date.parse(payload.expiresAt) <= Date.now()
  )
    throw new Error('DELIVERY_PAYLOAD_INVALID_OR_EXPIRED');
  return payload;
}

function deliveryConfiguration(): { url: URL; apiKey: string } | null {
  const rawUrl = process.env.IDENTITY_EMAIL_DELIVERY_URL?.trim();
  const apiKey = process.env.IDENTITY_EMAIL_DELIVERY_API_KEY?.trim();
  if (!rawUrl && !apiKey) return null;
  if (!rawUrl || !apiKey)
    throw new Error('Identity email delivery URL and API key must be configured together');
  const url = new URL(rawUrl);
  if (
    (url.protocol !== 'https:' && process.env.NODE_ENV === 'production') ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error(
      'Identity email delivery endpoint must be a credential-free HTTPS URL in production',
    );
  }
  return { url, apiKey };
}

@Injectable()
export class IdentityEmailDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IdentityEmailDeliveryWorker.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private paused = false;
  private readonly workerId = `identity-email:${randomUUID()}`;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    if (this.paused || (await isRuntimeMaintenanceActive())) {
      this.paused = true;
      return;
    }
    if (!deliveryConfiguration()) {
      this.logger.warn(
        'Identity email delivery is paused; configure the provider-neutral HTTPS delivery endpoint and credentials',
      );
      return;
    }
    this.timer = setInterval(() => {
      void this.processBatch().catch(() =>
        this.logger.error('Identity email delivery batch failed'),
      );
    }, 5_000);
    this.timer.unref();
    void this.processBatch().catch(() =>
      this.logger.error('Identity email delivery initial batch failed'),
    );
  }

  async pauseForMaintenance(): Promise<void> {
    this.paused = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const deadline = Date.now() + 120_000;
    while (this.running && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 25));
    if (this.running) throw new Error('BACKUP_WORKER_DRAIN_TIMEOUT');
  }

  resumeAfterMaintenance(): void {
    this.paused = false;
    this.onModuleInit();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pauseForMaintenance();
  }

  private async processBatch(): Promise<void> {
    if (this.paused || this.running) return;
    const configuration = deliveryConfiguration();
    if (!configuration) return;
    this.running = true;
    try {
      for (let processed = 0; processed < 10; processed += 1) {
        const claimed = await this.prisma.$queryRaw<ClaimedDelivery[]>`
          WITH candidates AS (
            SELECT id FROM outbox_messages
            WHERE event_type IN ('IDENTITY_INVITATION_EMAIL', 'IDENTITY_PASSWORD_RESET_EMAIL')
              AND status IN ('PENDING', 'RETRY_WAIT')
              AND available_at <= NOW()
              AND (lease_until IS NULL OR lease_until <= NOW())
            ORDER BY available_at, created_at
            FOR UPDATE SKIP LOCKED
            LIMIT 1
          )
          UPDATE outbox_messages AS message
          SET status = 'PROCESSING', lease_owner = ${this.workerId},
              lease_until = NOW() + INTERVAL '45 seconds',
              attempt_count = message.attempt_count + 1
          FROM candidates
          WHERE message.id = candidates.id
          RETURNING message.id, message.aggregate_id, message.event_type, message.payload, message.attempt_count
        `;
        const message = claimed[0];
        if (!message) break;

        const deliveryClaimed = await this.prisma.$executeRaw`
          UPDATE notification_deliveries SET status = 'PROCESSING', updated_at = NOW()
          WHERE outbox_message_id = ${message.id}::uuid AND status IN ('PENDING', 'RETRY_WAIT')
            AND EXISTS (
              SELECT 1 FROM outbox_messages
              WHERE id = ${message.id}::uuid AND status = 'PROCESSING'
                AND lease_owner = ${this.workerId} AND lease_until > NOW()
            )
        `;
        if (deliveryClaimed !== 1) {
          await this.prisma.$executeRaw`
            UPDATE outbox_messages SET status = 'CANCELLED',
              lease_owner = NULL, lease_until = NULL
            WHERE id = ${message.id}::uuid AND status = 'PROCESSING'
              AND lease_owner = ${this.workerId} AND lease_until > NOW()
          `;
          continue;
        }
        await this.deliver(message, configuration.url, configuration.apiKey);
      }
    } finally {
      this.running = false;
    }
  }

  private async deliver(message: ClaimedDelivery, endpoint: URL, apiKey: string): Promise<void> {
    let deliveryId: string | undefined;
    try {
      const payload = decryptEnvelope(message.payload);
      const expectedTemplate =
        message.event_type === 'IDENTITY_INVITATION_EMAIL'
          ? 'IDENTITY_INVITATION'
          : 'PASSWORD_RESET';
      if (payload.template !== expectedTemplate) throw new Error('DELIVERY_EVENT_MISMATCH');
      const deliveryRows = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM notification_deliveries
        WHERE outbox_message_id = ${message.id}::uuid AND channel = 'EMAIL'
        LIMIT 1
      `;
      deliveryId = deliveryRows[0]?.id;
      if (!deliveryId) throw new Error('DELIVERY_RECORD_MISSING');

      const tokenHash = createHash('sha256').update(payload.token, 'utf8').digest('hex');
      const activeTokens =
        message.event_type === 'IDENTITY_INVITATION_EMAIL'
          ? await this.prisma.$queryRaw<Array<{ id: string }>>`
            SELECT i.id FROM user_invitations i
            INNER JOIN users u ON u.id = i.user_id
            WHERE i.token_hash = ${tokenHash} AND i.consumed_at IS NULL AND i.revoked_at IS NULL
              AND i.expires_at > NOW() AND u.status = 'INVITED'
              AND u.normalized_email = i.email_normalized
            LIMIT 1
          `
          : await this.prisma.$queryRaw<Array<{ id: string }>>`
            SELECT p.id FROM password_reset_tokens p
            INNER JOIN users u ON u.id = p.user_id
            WHERE p.token_hash = ${tokenHash} AND p.consumed_at IS NULL AND p.revoked_at IS NULL
              AND p.expires_at > NOW() AND u.status = 'ACTIVE'
              AND u.email_verified_at IS NOT NULL AND u.normalized_email = p.email_normalized
            LIMIT 1
          `;
      if (!activeTokens[0]) {
        await this.prisma.$transaction(async (tx) => {
          const released = await tx.$executeRaw`
            UPDATE outbox_messages SET status = 'CANCELLED',
              lease_owner = NULL, lease_until = NULL
            WHERE id = ${message.id}::uuid AND status = 'PROCESSING'
              AND lease_owner = ${this.workerId} AND lease_until > NOW()
          `;
          if (released !== 1) return;
          const deliveryCancelled = await tx.$executeRaw`
            UPDATE notification_deliveries SET status = 'CANCELLED', updated_at = NOW()
            WHERE id = ${deliveryId}::uuid AND status = 'PROCESSING'
          `;
          if (deliveryCancelled !== 1) throw new Error('DELIVERY_STATE_CONFLICT');
          await tx.$executeRaw`
            INSERT INTO notification_delivery_attempts (
              notification_delivery_id, attempt_number, status, error_code, attempted_at
            ) VALUES (
              ${deliveryId}::uuid, ${message.attempt_count}, 'CANCELLED', 'TOKEN_INACTIVE', NOW()
            )
          `;
        });
        return;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
          'x-idempotency-key': message.id,
        },
        body: JSON.stringify({
          to: payload.recipient,
          template: payload.template,
          token: payload.token,
          expiresAt: payload.expiresAt,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`PROVIDER_HTTP_${response.status}`);
      const providerResponse = (await response.json().catch(() => ({}))) as {
        id?: unknown;
        reference?: unknown;
      };
      const providerReference =
        typeof providerResponse.id === 'string'
          ? providerResponse.id.slice(0, 180)
          : typeof providerResponse.reference === 'string'
            ? providerResponse.reference.slice(0, 180)
            : null;

      await this.prisma.$transaction(async (tx) => {
        const completed = await tx.$executeRaw`
          UPDATE outbox_messages SET status = 'PROCESSED', processed_at = NOW(),
            lease_owner = NULL, lease_until = NULL, last_error = NULL
          WHERE id = ${message.id}::uuid AND status = 'PROCESSING'
            AND lease_owner = ${this.workerId} AND lease_until > NOW()
        `;
        if (completed !== 1) return;
        const deliveryUpdated = await tx.$executeRaw`
          UPDATE notification_deliveries SET status = 'DELIVERED',
            provider_reference = ${providerReference}, delivered_at = NOW(), updated_at = NOW()
          WHERE id = ${deliveryId}::uuid AND status = 'PROCESSING'
        `;
        if (deliveryUpdated !== 1) throw new Error('DELIVERY_STATE_CONFLICT');
        await tx.$executeRaw`
          INSERT INTO notification_delivery_attempts (
            notification_delivery_id, attempt_number, status, provider_reference, attempted_at
          ) VALUES (${deliveryId}::uuid, ${message.attempt_count}, 'SUCCEEDED', ${providerReference}, NOW())
        `;
      });
    } catch (error) {
      const errorCode =
        error instanceof Error && /^[A-Z0-9_]{1,120}$/.test(error.message)
          ? error.message
          : 'DELIVERY_FAILED';
      await this.prisma.$transaction(async (tx) => {
        const deadLetter = message.attempt_count >= 8;
        const delaySeconds = Math.min(3_600, 2 ** Math.min(message.attempt_count, 10));
        const released = await tx.$executeRaw`
          UPDATE outbox_messages SET status = ${deadLetter ? 'DEAD_LETTER' : 'RETRY_WAIT'},
            available_at = NOW() + (${delaySeconds} * INTERVAL '1 second'),
            lease_owner = NULL, lease_until = NULL, last_error = ${errorCode},
            dead_lettered_at = CASE WHEN ${deadLetter} THEN NOW() ELSE NULL END
          WHERE id = ${message.id}::uuid AND status = 'PROCESSING'
            AND lease_owner = ${this.workerId} AND lease_until > NOW()
        `;
        if (released !== 1) return;
        if (deliveryId) {
          const deliveryUpdated = await tx.$executeRaw`
            UPDATE notification_deliveries SET status = ${deadLetter ? 'FAILED' : 'RETRY_WAIT'}, updated_at = NOW()
            WHERE id = ${deliveryId}::uuid AND status = 'PROCESSING'
          `;
          if (deliveryUpdated !== 1) throw new Error('DELIVERY_STATE_CONFLICT');
          await tx.$executeRaw`
            INSERT INTO notification_delivery_attempts (
              notification_delivery_id, attempt_number, status, error_code, attempted_at, next_attempt_at
            ) VALUES (
              ${deliveryId}::uuid, ${message.attempt_count},
              'FAILED', ${errorCode}, NOW(),
              CASE WHEN ${deadLetter} THEN NULL ELSE NOW() + (${delaySeconds} * INTERVAL '1 second') END
            )
          `;
        }
      });
      this.logger.warn(
        `Identity email delivery attempt failed; message=${message.id}; code=${errorCode}`,
      );
    }
  }
}
