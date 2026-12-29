import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import { WhatsAppRecipientProtectionService } from './recipient-protection.service.js';

type WhatsAppDeliveryTransaction = Pick<PrismaService, '$queryRawUnsafe'>;
type DeliveryRow = { id: string };
type RecipientRow = { recipient_ciphertext: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

@Injectable()
export class WhatsAppDeliveryPersistence {
  constructor(private readonly recipients: WhatsAppRecipientProtectionService) {}

  revealRecipient(ciphertext: string): string {
    return this.recipients.reveal(ciphertext);
  }

  async createPending(
    tx: WhatsAppDeliveryTransaction,
    outboxMessageId: string,
    recipient: string,
  ): Promise<{ notificationDeliveryId: string }> {
    if (!UUID_PATTERN.test(outboxMessageId)) {
      throw new BadRequestException({ code: 'WHATSAPP_OUTBOX_REFERENCE_INVALID' });
    }
    if (typeof recipient !== 'string' || !E164_PATTERN.test(recipient)) {
      throw new BadRequestException({ code: 'WHATSAPP_RECIPIENT_INVALID' });
    }

    const protectedRecipient = this.recipients.protect(recipient);
    const inserted = await tx.$queryRawUnsafe<DeliveryRow[]>(
      'INSERT INTO notification_deliveries (' +
        'outbox_message_id, recipient, recipient_normalized, recipient_ciphertext, ' +
        'recipient_lookup_hash, recipient_masked, channel, status' +
        ") VALUES ($1::uuid, NULL, NULL, $2, $3, $4, 'WHATSAPP', 'PENDING') " +
        'ON CONFLICT (outbox_message_id, recipient_lookup_hash, channel) ' +
        "WHERE channel = 'WHATSAPP' DO NOTHING " +
        'RETURNING id::text AS id',
      outboxMessageId,
      protectedRecipient.ciphertext,
      protectedRecipient.lookupHash,
      protectedRecipient.masked,
    );
    if (inserted[0]) return { notificationDeliveryId: inserted[0].id };

    const existing = await tx.$queryRawUnsafe<DeliveryRow[]>(
      'SELECT id::text AS id FROM notification_deliveries ' +
        'WHERE outbox_message_id = $1::uuid AND recipient_lookup_hash = $2 ' +
        "AND channel = 'WHATSAPP' LIMIT 1",
      outboxMessageId,
      protectedRecipient.lookupHash,
    );
    if (!existing[0]) {
      throw new InternalServerErrorException({
        code: 'WHATSAPP_DELIVERY_IDEMPOTENCY_LOOKUP_FAILED',
      });
    }
    return { notificationDeliveryId: existing[0].id };
  }

  async revealForfeitedParticipantRecipient(
    tx: WhatsAppDeliveryTransaction,
    outboxMessageId: string,
    workerId: string,
  ): Promise<{ participantId: string; recipient: string } | null> {
    if (!UUID_PATTERN.test(outboxMessageId) || !workerId.trim() || workerId.length > 120) {
      throw new BadRequestException({ code: 'WHATSAPP_DELIVERY_LEASE_REFERENCE_INVALID' });
    }
    const rows = await tx.$queryRawUnsafe<
      Array<{ participant_id: string; phone_ciphertext: string | null }>
    >(
      'SELECT participant.id::text AS participant_id, participant.phone_ciphertext ' +
        'FROM outbox_messages message ' +
        'INNER JOIN booking_participants participant ON participant.id = message.aggregate_id ' +
        "WHERE message.id = $1::uuid AND message.event_type = 'booking.participant.forfeited.v1' " +
        "AND message.status = 'PROCESSING' AND message.lease_owner = $2 AND message.lease_until > NOW() " +
        "AND participant.status = 'FORFEITED' LIMIT 1",
      outboxMessageId,
      workerId,
    );
    const row = rows[0];
    if (!row?.phone_ciphertext) return null;
    return {
      participantId: row.participant_id,
      recipient: this.recipients.reveal(row.phone_ciphertext),
    };
  }

  async revealForActiveLease(
    tx: WhatsAppDeliveryTransaction,
    notificationDeliveryId: string,
    workerId: string,
  ): Promise<string | null> {
    if (!UUID_PATTERN.test(notificationDeliveryId) || !workerId.trim() || workerId.length > 120) {
      throw new BadRequestException({ code: 'WHATSAPP_DELIVERY_LEASE_REFERENCE_INVALID' });
    }
    const rows = await tx.$queryRawUnsafe<RecipientRow[]>(
      'SELECT delivery.recipient_ciphertext ' +
        'FROM notification_deliveries AS delivery ' +
        'INNER JOIN outbox_messages AS message ON message.id = delivery.outbox_message_id ' +
        "WHERE delivery.id = $1::uuid AND delivery.channel = 'WHATSAPP' " +
        "AND delivery.status = 'PROCESSING' AND message.status = 'PROCESSING' " +
        'AND message.lease_owner = $2 AND message.lease_until > NOW() LIMIT 1',
      notificationDeliveryId,
      workerId,
    );
    const ciphertext = rows[0]?.recipient_ciphertext;
    return ciphertext ? this.recipients.reveal(ciphertext) : null;
  }
}
