import { Injectable } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';

type ProviderStatus = {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  errors?: Array<{ code?: number }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function collectStatuses(
  payload: unknown,
): Array<{ phoneNumberId: string; status: ProviderStatus }> {
  if (!isRecord(payload) || !Array.isArray(payload.entry)) return [];
  const collected: Array<{ phoneNumberId: string; status: ProviderStatus }> = [];
  for (const entry of payload.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      if (!isRecord(change) || !isRecord(change.value)) continue;
      const value = change.value;
      const metadata = isRecord(value.metadata) ? value.metadata : {};
      const phoneNumberId =
        typeof metadata.phone_number_id === 'string' ? metadata.phone_number_id : '';
      if (!Array.isArray(value.statuses)) continue;
      for (const rawStatus of value.statuses) {
        if (
          !isRecord(rawStatus) ||
          typeof rawStatus.id !== 'string' ||
          rawStatus.id.length < 8 ||
          rawStatus.id.length > 180 ||
          !['sent', 'delivered', 'read', 'failed'].includes(String(rawStatus.status))
        )
          continue;
        const errors = Array.isArray(rawStatus.errors)
          ? rawStatus.errors
              .filter(isRecord)
              .flatMap((error) =>
                typeof error.code === 'number' &&
                Number.isSafeInteger(error.code) &&
                error.code >= 0
                  ? [{ code: error.code }]
                  : [],
              )
          : [];
        collected.push({
          phoneNumberId,
          status: {
            id: rawStatus.id,
            status: rawStatus.status as ProviderStatus['status'],
            ...(errors.length ? { errors } : {}),
          },
        });
      }
    }
  }
  return collected;
}

@Injectable()
export class WhatsAppWebhookService {
  constructor(private readonly prisma: PrismaService) {}

  async applyDeliveryStatuses(
    payload: unknown,
  ): Promise<{ received: number; updated: number; ignored: number }> {
    const configuredPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? '';
    const statuses = collectStatuses(payload);
    let updated = 0;
    let ignored = 0;

    for (const item of statuses) {
      if (!configuredPhoneNumberId || item.phoneNumberId !== configuredPhoneNumberId) {
        ignored += 1;
        continue;
      }
      if (
        item.status.status === 'sent' ||
        item.status.status === 'delivered' ||
        item.status.status === 'read'
      ) {
        const deliveryStatus =
          item.status.status === 'read'
            ? 'READ'
            : item.status.status === 'delivered'
              ? 'DELIVERED'
              : 'SENT';
        const count = await this.prisma.$executeRawUnsafe(
          'UPDATE notification_deliveries SET status = CASE ' +
            "WHEN status = 'READ' OR $2 = 'READ' THEN 'READ' " +
            "WHEN status = 'DELIVERED' OR $2 = 'DELIVERED' THEN 'DELIVERED' " +
            "ELSE 'SENT' END, " +
            "delivered_at = CASE WHEN $2 IN ('DELIVERED', 'READ') " +
            'THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END, updated_at = NOW() ' +
            "WHERE channel = 'WHATSAPP' AND provider_reference = $1 AND status IN ('ACCEPTED', 'SENT', 'DELIVERED', 'READ')",
          item.status.id,
          deliveryStatus,
        );
        if (count > 0) updated += 1;
        else ignored += 1;
        continue;
      }

      const errorCode = item.status.errors?.[0]?.code;
      const safeCode =
        errorCode === undefined
          ? 'WHATSAPP_PROVIDER_DELIVERY_FAILED'
          : 'WHATSAPP_PROVIDER_DELIVERY_FAILED_' + String(errorCode);
      const rows = await this.prisma.$queryRawUnsafe<Array<{ outbox_message_id: string }>>(
        "UPDATE notification_deliveries SET status = 'FAILED', updated_at = NOW() " +
          "WHERE channel = 'WHATSAPP' AND provider_reference = $1 AND status IN ('ACCEPTED', 'SENT') " +
          'RETURNING outbox_message_id::text AS outbox_message_id',
        item.status.id,
      );
      const outboxMessageId = rows[0]?.outbox_message_id;
      if (outboxMessageId) {
        await this.prisma.$executeRawUnsafe(
          "UPDATE outbox_messages SET last_error = $2 WHERE id = $1::uuid AND event_type IN ('WHATSAPP_AUTOMATIC_TEMPLATE_V1', 'WHATSAPP_MANUAL_TEMPLATE_V1')",
          outboxMessageId,
          safeCode,
        );
        updated += 1;
      } else {
        ignored += 1;
      }
    }
    return { received: statuses.length, updated, ignored };
  }
}
