import { randomBytes } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParticipantPiiEncryptionService } from '../../../../src/modules/booking/security/participant-pii-encryption.service.js';
import { WhatsAppDeliveryPersistence } from '../../../../src/modules/whatsapp/whatsapp-delivery.persistence.js';
import { WhatsAppRecipientProtectionService } from '../../../../src/modules/whatsapp/whatsapp-recipient-protection.service.js';

const names = [
  'PARTICIPANT_PII_ENCRYPTION_KEY_V1',
  'PARTICIPANT_PII_ENCRYPTION_KEY_V2',
  'PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION',
  'WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY',
] as const;
const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
const OUTBOX_ID = '11111111-1111-4111-8111-111111111111';
const DELIVERY_ID = '22222222-2222-4222-8222-222222222222';
const PHONE = '+6281234567890';

afterEach(() => {
  for (const name of names) {
    const value = previous[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

function createPersistence() {
  process.env.PARTICIPANT_PII_ENCRYPTION_KEY_V1 = randomBytes(32).toString('base64');
  process.env.PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION = 'v1';
  process.env.WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY = randomBytes(32).toString('base64');
  const protection = new WhatsAppRecipientProtectionService(new ParticipantPiiEncryptionService());
  return { protection, persistence: new WhatsAppDeliveryPersistence(protection) };
}

describe('WhatsAppDeliveryPersistence', () => {
  it('writes ciphertext, keyed hash and masked display without passing plaintext to SQL', async () => {
    const { persistence } = createPersistence();
    const query = vi.fn().mockResolvedValue([{ id: DELIVERY_ID }]);
    const result = await persistence.createPending(
      { $queryRawUnsafe: query } as never,
      OUTBOX_ID,
      PHONE,
    );

    expect(result).toEqual({ notificationDeliveryId: DELIVERY_ID });
    expect(query).toHaveBeenCalledOnce();
    const [sql, ...parameters] = query.mock.calls[0] ?? [];
    expect(String(sql)).toContain('recipient_ciphertext');
    expect(String(sql)).toContain('recipient_lookup_hash');
    expect(String(sql)).toContain('recipient_normalized');
    expect(parameters).toHaveLength(4);
    expect(parameters).not.toContain(PHONE);
    expect(parameters[0]).toBe(OUTBOX_ID);
    expect(String(parameters[1])).not.toContain(PHONE);
    expect(parameters[2]).toMatch(/^[a-f0-9]{64}$/);
    expect(parameters[3]).toBe('+62*********90');
  });

  it('returns the existing delivery id on an idempotent duplicate', async () => {
    const { persistence } = createPersistence();
    const query = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: DELIVERY_ID }]);
    const result = await persistence.createPending(
      { $queryRawUnsafe: query } as never,
      OUTBOX_ID,
      PHONE,
    );

    expect(result).toEqual({ notificationDeliveryId: DELIVERY_ID });
    expect(query).toHaveBeenCalledTimes(2);
    expect(String(query.mock.calls[0]?.[0])).toContain('ON CONFLICT');
    expect(String(query.mock.calls[1]?.[0])).toContain('recipient_lookup_hash');
  });

  it('reveals a recipient only while its delivery and Outbox lease are active', async () => {
    const { protection, persistence } = createPersistence();
    const ciphertext = protection.protect(PHONE).ciphertext;
    const query = vi.fn().mockResolvedValue([{ recipient_ciphertext: ciphertext }]);
    const recipient = await persistence.revealForActiveLease(
      { $queryRawUnsafe: query } as never,
      DELIVERY_ID,
      'whatsapp-worker:lease-1',
    );

    expect(recipient).toBe(PHONE);
    expect(String(query.mock.calls[0]?.[0])).toContain('message.lease_until > NOW()');
    expect(query.mock.calls[0]?.slice(1)).toEqual([DELIVERY_ID, 'whatsapp-worker:lease-1']);
  });

  it('does not reveal a recipient after the lease is absent or expired', async () => {
    const { persistence } = createPersistence();
    const query = vi.fn().mockResolvedValue([]);
    await expect(
      persistence.revealForActiveLease(
        { $queryRawUnsafe: query } as never,
        DELIVERY_ID,
        'whatsapp-worker:lease-2',
      ),
    ).resolves.toBeNull();
  });

  it('rejects invalid references and recipient numbers before database access', async () => {
    const { persistence } = createPersistence();
    const query = vi.fn();
    await expect(
      persistence.createPending({ $queryRawUnsafe: query } as never, 'not-a-uuid', PHONE),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      persistence.createPending({ $queryRawUnsafe: query } as never, OUTBOX_ID, '081234567890'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('reveals a forfeited participant phone only under the active source Outbox lease', async () => {
    const { protection, persistence } = createPersistence();
    const ciphertext = protection.protect(PHONE).ciphertext;
    const participantId = '33333333-3333-4333-8333-333333333333';
    const query = vi
      .fn()
      .mockResolvedValue([{ participant_id: participantId, phone_ciphertext: ciphertext }]);
    const result = await persistence.revealForfeitedParticipantRecipient(
      { $queryRawUnsafe: query } as never,
      OUTBOX_ID,
      'whatsapp-worker:lease-forfeiture',
    );

    expect(result).toEqual({ participantId, recipient: PHONE });
    expect(String(query.mock.calls[0]?.[0])).toContain("participant.status = 'FORFEITED'");
    expect(String(query.mock.calls[0]?.[0])).toContain('message.lease_until > NOW()');
    expect(query.mock.calls[0]?.slice(1)).toEqual([OUTBOX_ID, 'whatsapp-worker:lease-forfeiture']);
  });

  it('does not reveal a forfeited participant phone when no encrypted phone is available', async () => {
    const { persistence } = createPersistence();
    const query = vi
      .fn()
      .mockResolvedValue([
        { participant_id: '33333333-3333-4333-8333-333333333333', phone_ciphertext: null },
      ]);
    await expect(
      persistence.revealForfeitedParticipantRecipient(
        { $queryRawUnsafe: query } as never,
        OUTBOX_ID,
        'whatsapp-worker:lease-forfeiture',
      ),
    ).resolves.toBeNull();
  });
});
