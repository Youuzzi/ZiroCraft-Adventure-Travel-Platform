import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';

type OutboxTransaction = Pick<PrismaService, '$queryRawUnsafe'>;
type CreatedOutboxRow = { id: string };

export type EnqueueOutboxInput = {
  deduplicationKey: string;
  eventType: string;
  eventVersion: number;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
};

@Injectable()
export class OutboxService {
  async enqueue(
    tx: OutboxTransaction,
    input: EnqueueOutboxInput,
  ): Promise<{ outboxMessageId: string }> {
    this.validate(input);
    const payload = this.serializePayload(input.payload);

    const rows = await tx.$queryRawUnsafe<CreatedOutboxRow[]>(
      'INSERT INTO outbox_messages (' +
        'deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status' +
        ") VALUES ($1, $2, $3::integer, $4, $5::uuid, $6::jsonb, 'PENDING') " +
        'RETURNING id::text AS id',
      input.deduplicationKey,
      input.eventType,
      input.eventVersion,
      input.aggregateType,
      input.aggregateId,
      payload,
    );

    if (!rows[0]) {
      throw new InternalServerErrorException({ code: 'OUTBOX_ENQUEUE_FAILED' });
    }
    return { outboxMessageId: rows[0].id };
  }

  async enqueueIdempotent(
    tx: OutboxTransaction,
    input: EnqueueOutboxInput,
  ): Promise<{ outboxMessageId: string } | null> {
    this.validate(input);
    const payload = this.serializePayload(input.payload);
    const rows = await tx.$queryRawUnsafe<CreatedOutboxRow[]>(
      'INSERT INTO outbox_messages (' +
        'deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status' +
        ") VALUES ($1, $2, $3::integer, $4, $5::uuid, $6::jsonb, 'PENDING') " +
        'ON CONFLICT (deduplication_key) DO NOTHING RETURNING id::text AS id',
      input.deduplicationKey,
      input.eventType,
      input.eventVersion,
      input.aggregateType,
      input.aggregateId,
      payload,
    );
    return rows[0] ? { outboxMessageId: rows[0].id } : null;
  }

  private serializePayload(value: Record<string, unknown>): string {
    try {
      const serialized = JSON.stringify(value);
      if (typeof serialized !== 'string') {
        throw new Error('Outbox payload did not serialize to JSON');
      }
      return serialized;
    } catch {
      throw new BadRequestException({ code: 'OUTBOX_PAYLOAD_INVALID' });
    }
  }

  private validate(input: EnqueueOutboxInput): void {
    if (
      !input.deduplicationKey.trim() ||
      input.deduplicationKey.length > 180 ||
      !input.eventType.trim() ||
      input.eventType.length > 120 ||
      !Number.isSafeInteger(input.eventVersion) ||
      input.eventVersion < 1 ||
      !input.aggregateType.trim() ||
      input.aggregateType.length > 80 ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        input.aggregateId,
      ) ||
      !input.payload ||
      typeof input.payload !== 'object' ||
      Array.isArray(input.payload)
    ) {
      throw new BadRequestException({ code: 'OUTBOX_EVENT_INVALID' });
    }
  }
}
