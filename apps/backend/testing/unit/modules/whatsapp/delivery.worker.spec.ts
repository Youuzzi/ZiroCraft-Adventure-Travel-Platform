import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { WhatsAppCloudApiClient } from '../../../../src/modules/whatsapp/cloud-api.client.js';
import { WhatsAppDeliveryPersistence } from '../../../../src/modules/whatsapp/delivery.persistence.js';
import type { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';
import { WhatsAppDeliveryWorker } from '../../../../src/modules/whatsapp/delivery.worker.js';

const messageId = '11111111-1111-4111-8111-111111111111';
const deliveryId = '22222222-2222-4222-8222-222222222222';

function fixture(
  options: {
    eventType?: string;
    enabled?: boolean;
    balanceReminderCandidates?: Array<{
      participant_id: string;
      booking_id: string;
      departure_id: string;
      phone_ciphertext: string;
      reminder_day: 3 | 7;
    }>;
    remainingShares?: Array<{ participantId: string; amountMinor: bigint }>;
    balanceReminderSource?: {
      participant_id: string;
      booking_id: string;
      full_name: string | null;
      full_name_ciphertext: string | null;
      booking_reference: string;
      departure_reference: string;
    };
  } = {},
) {
  const eventType = options.eventType ?? 'WHATSAPP_MANUAL_TEMPLATE_V1';
  const txQuery = vi.fn(
    async (
      sql: string,
      ...args: unknown[]
    ): Promise<
      Array<
        | { id: string }
        | { participant_id: string; phone_ciphertext: string }
        | { booker_id: string; phone: string | null; phone_ciphertext?: string | null }
        | {
            participant_id: string;
            booking_id: string;
            departure_id: string;
            phone_ciphertext: string;
            reminder_day: 3 | 7;
          }
        | {
            full_name: string;
            full_name_ciphertext?: string | null;
            booking_reference: string;
            participant_reference: string;
            departure_reference: string;
            trip_title: string;
          }
      >
    > => {
      if (sql.includes('WITH jakarta_clock AS')) {
        return options.balanceReminderCandidates ?? [];
      }
      if (sql.includes('UPDATE outbox_messages message SET status =')) {
        return options.enabled === false &&
          Array.isArray(args[0]) &&
          args[0].includes('WHATSAPP_AUTOMATIC_TEMPLATE_V1')
          ? [{ id: messageId }]
          : [];
      }
      return [];
    },
  );
  const txExecute = vi.fn(async () => 1);
  const tx = { $queryRawUnsafe: txQuery, $executeRawUnsafe: txExecute };
  const query = vi.fn(async (sql: string): Promise<Array<Record<string, unknown>>> => {
    if (sql.includes('WITH candidate AS')) {
      if (options.enabled === false && eventType === 'WHATSAPP_AUTOMATIC_TEMPLATE_V1') return [];
      return query.mock.calls.filter((call) => call[0].includes('WITH candidate AS')).length === 1
        ? [
            {
              id: messageId,
              attempt_count: 1,
              event_type: eventType,
              aggregate_id: '33333333-3333-4333-8333-333333333333',
            },
          ]
        : [];
    }
    if (sql.includes('SELECT message.event_type, message.payload')) {
      return [
        {
          id: deliveryId,
          event_type: eventType,
          payload: {
            templateName: 'booking_confirmation',
            languageCode: 'id',
            ...(eventType === 'WHATSAPP_BOOKING_CONFIRMATION_V1'
              ? { notificationKind: 'BOOKING_CONFIRMED' }
              : eventType === 'WHATSAPP_BOOKING_SUMMARY_V1'
                ? { notificationKind: 'BOOKING_SUMMARY' }
                : {}),
          },
          aggregate_id: '33333333-3333-4333-8333-333333333333',
        },
      ];
    }
    if (sql.includes('SELECT participant.id::text AS participant_id, booking.id::text AS booking_id'))
      return options.balanceReminderSource ? [options.balanceReminderSource] : [];
    if (sql.includes('COUNT(DISTINCT participant.id)'))
      return [
        {
          booking_reference: 'BKG-ONE',
          trip_title: 'Trip One',
          departure_references: 'DEP-ONE',
          participant_count: 2,
          confirmation_status: 'Terkonfirmasi',
        },
      ];
    if (sql.includes('SELECT participant.full_name'))
      return [
        {
          full_name: 'Participant One',
          booking_reference: 'BKG-ONE',
          participant_reference: 'P-ONE',
          departure_reference: 'DEP-ONE',
          trip_title: 'Trip One',
        },
      ];
    if (sql.includes('SELECT COALESCE((SELECT setting_value'))
      return [{ enabled: options.enabled ?? true }];
    if (sql.includes('SELECT EXISTS (')) return [{ enabled: options.enabled ?? true }];
    return [];
  });
  const execute = vi.fn(async () => 1);
  const prisma = {
    $queryRawUnsafe: query,
    $executeRawUnsafe: execute,
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const deliveries = {
    revealRecipient: vi.fn((ciphertext: string) => ciphertext),
    revealForActiveLease: vi.fn().mockResolvedValue('+6281234567890'),
    revealForfeitedParticipantRecipient: vi.fn().mockResolvedValue({
      participantId: '33333333-3333-4333-8333-333333333333',
      recipient: '+6281234567890',
    }),
    createPending: vi.fn().mockResolvedValue({ notificationDeliveryId: deliveryId }),
  };
  const outbox = {
    enqueue: vi.fn().mockResolvedValue({ outboxMessageId: '44444444-4444-4444-8444-444444444444' }),
    enqueueIdempotent: vi
      .fn()
      .mockResolvedValue({ outboxMessageId: '55555555-5555-4555-8555-555555555555' }),
  };
  const client = { sendTemplate: vi.fn().mockResolvedValue({ providerMessageId: 'wamid.test' }) };
  const pii = { decrypt: vi.fn((ciphertext: string) => ciphertext) };
  const allocation = {
    getRemainingActiveParticipantShares: vi
      .fn()
      .mockResolvedValue(options.remainingShares ?? []),
  };
  const worker = new WhatsAppDeliveryWorker(
    prisma as unknown as PrismaService,
    client as unknown as WhatsAppCloudApiClient,
    deliveries as unknown as WhatsAppDeliveryPersistence,
    outbox as unknown as OutboxService,
    allocation as never,
    pii as never,
  );
  return {
    worker,
    prisma,
    query,
    execute,
    tx,
    txQuery,
    txExecute,
    deliveries,
    client,
    outbox,
    allocation,
    pii,
  };
}

describe('WhatsAppDeliveryWorker', () => {
  it('rechecks the current participant balance and formats the reminder amount at delivery time', async () => {
    const participantId = '66666666-6666-4666-8666-666666666666';
    const f = fixture({
      balanceReminderSource: {
        participant_id: participantId,
        booking_id: '77777777-7777-4777-8777-777777777777',
        full_name: 'Participant One',
        full_name_ciphertext: null,
        booking_reference: 'NUN-REMINDER-01',
        departure_reference: 'DEP-REMINDER-01',
      },
      remainingShares: [{ participantId, amountMinor: 250000n }],
    });

    const parameters = await (
      f.worker as unknown as {
        balanceReminderParameters: (id: string, day: 3 | 7) => Promise<string[] | null>;
      }
    ).balanceReminderParameters(participantId, 7);

    expect(parameters).toEqual([
      'Participant One',
      'NUN-REMINDER-01',
      'DEP-REMINDER-01',
      'H-7',
      '250.000',
    ]);
    expect(f.query.mock.calls[0]?.[0]).toContain('Asia/Jakarta');
    expect(f.allocation.getRemainingActiveParticipantShares).toHaveBeenCalledWith(
      f.tx,
      '77777777-7777-4777-8777-777777777777',
    );
  });

  it('enqueues one H-7/H-3 reminder with a non-PII payload and a stable deduplication key', async () => {
    const previousName = process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE;
    vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME', 'balance_reminder');
    vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE', 'id');
    const participantId = '66666666-6666-4666-8666-666666666666';
    const f = fixture({
      balanceReminderCandidates: [
        {
          participant_id: participantId,
          booking_id: '77777777-7777-4777-8777-777777777777',
          departure_id: '88888888-8888-4888-8888-888888888888',
          phone_ciphertext: 'encrypted-phone',
          reminder_day: 7,
        },
      ],
      remainingShares: [{ participantId, amountMinor: 250000n }],
    });

    try {
      await (
        f.worker as unknown as { enqueueDueBalanceReminders: () => Promise<void> }
      ).enqueueDueBalanceReminders();

      expect(f.txQuery).toHaveBeenCalledTimes(1);
      expect(f.txQuery.mock.calls[0]?.[0]).toContain('Asia/Jakarta');
      expect(f.txQuery.mock.calls[0]?.[0]).toContain('IN (7, 3)');
      expect(f.txQuery.mock.calls[0]?.[0]).toContain(
        "setting.updated_at <= (jakarta_clock.today::timestamp AT TIME ZONE 'Asia/Jakarta')",
      );
      expect(f.outbox.enqueueIdempotent).toHaveBeenCalledWith(
        f.tx,
        expect.objectContaining({
          deduplicationKey:
            'whatsapp:balance-reminder:88888888-8888-4888-8888-888888888888:' +
            participantId +
            ':H-7',
          eventType: 'WHATSAPP_AUTOMATIC_TEMPLATE_V1',
          aggregateId: participantId,
          payload: {
            templateName: 'balance_reminder',
            languageCode: 'id',
            notificationKind: 'BALANCE_REMINDER',
            reminderDay: 7,
          },
        }),
      );
      expect(JSON.stringify(f.outbox.enqueueIdempotent.mock.calls)).not.toContain(
        'encrypted-phone',
      );
      expect(f.deliveries.createPending).toHaveBeenCalledWith(
        f.tx,
        '55555555-5555-4555-8555-555555555555',
        'encrypted-phone',
      );
    } finally {
      if (previousName === undefined) delete process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME;
      else vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME', previousName);
      if (previousLanguage === undefined)
        delete process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE;
      else vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE', previousLanguage);
    }
  });

  it('does not enqueue a balance reminder when the participant has no remaining balance', async () => {
    const previousName = process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE;
    vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME', 'balance_reminder');
    vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE', 'id');
    const participantId = '66666666-6666-4666-8666-666666666666';
    const f = fixture({
      balanceReminderCandidates: [
        {
          participant_id: participantId,
          booking_id: '77777777-7777-4777-8777-777777777777',
          departure_id: '88888888-8888-4888-8888-888888888888',
          phone_ciphertext: 'encrypted-phone',
          reminder_day: 3,
        },
      ],
      remainingShares: [{ participantId, amountMinor: 0n }],
    });

    try {
      await (
        f.worker as unknown as { enqueueDueBalanceReminders: () => Promise<void> }
      ).enqueueDueBalanceReminders();
      expect(f.txQuery).toHaveBeenCalledTimes(1);
      expect(f.outbox.enqueueIdempotent).not.toHaveBeenCalled();
      expect(f.deliveries.createPending).not.toHaveBeenCalled();
    } finally {
      if (previousName === undefined) delete process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME;
      else vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME', previousName);
      if (previousLanguage === undefined)
        delete process.env.WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE;
      else vi.stubEnv('WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE', previousLanguage);
    }
  });
  it('decrypts participant name with the participant-name purpose for confirmation templates', async () => {
    const f = fixture();
    f.query.mockResolvedValue([
      {
        full_name: 'Legacy plaintext name',
        full_name_ciphertext: 'encrypted-participant-name',
        booking_reference: 'NUN-ONE',
        participant_reference: 'PAX-ONE',
        departure_reference: 'DEP-ONE',
        trip_title: 'Trip One',
      },
    ]);
    const readParameters = Reflect.get(f.worker, 'bookingConfirmationParameters') as (
      participantId: string,
    ) => Promise<{ full_name: string } | null>;

    const result = await readParameters.call(f.worker, '33333333-3333-4333-8333-333333333333');

    expect(result?.full_name).toBe('encrypted-participant-name');
    expect(f.pii.decrypt).toHaveBeenCalledWith('encrypted-participant-name', 'PARTICIPANT_NAME');
  });

  it('decrypts Booker WhatsApp recipient from Booker-purpose ciphertext', async () => {
    const previousName = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
    process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME = 'booking_confirmation';
    process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE = 'id';
    const f = fixture();
    f.pii.decrypt.mockReturnValue('+6281234567890');
    f.txQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM booking_participants participant')) return [];
      if (sql.includes('SELECT booker.id::text AS booker_id')) {
        return [
          {
            booker_id: '55555555-5555-4555-8555-555555555555',
            phone: null,
            phone_ciphertext: 'encrypted-booker-phone',
          },
        ];
      }
      return [];
    });
    const enqueue = Reflect.get(f.worker, 'enqueueBookingConfirmations') as (message: {
      id: string;
      attempt_count: number;
      event_type: string;
      aggregate_id: string;
    }) => Promise<void>;
    try {
      await enqueue.call(f.worker, {
        id: messageId,
        attempt_count: 1,
        event_type: 'BOOKING_CONFIRMED',
        aggregate_id: '33333333-3333-4333-8333-333333333333',
      });
      expect(f.pii.decrypt).toHaveBeenCalledWith('encrypted-booker-phone', 'BOOKER_PHONE');
      expect(f.deliveries.createPending).toHaveBeenCalledWith(
        expect.anything(),
        '44444444-4444-4444-8444-444444444444',
        '+6281234567890',
      );
    } finally {
      if (previousName === undefined)
        delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
      else process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME = previousName;
      if (previousLanguage === undefined)
        delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
      else process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE = previousLanguage;
    }
  });

  it('cancels queued automatic messages while automation is OFF before claiming work', async () => {
    const f = fixture({ eventType: 'WHATSAPP_AUTOMATIC_TEMPLATE_V1', enabled: false });
    await f.worker.processBatch();

    expect(f.txQuery).toHaveBeenCalledWith(
      expect.stringContaining('message.event_type = ANY($1::varchar[])'),
      [
        'WHATSAPP_AUTOMATIC_TEMPLATE_V1',
        'WHATSAPP_BOOKING_CONFIRMATION_V1',
        'WHATSAPP_BOOKING_SUMMARY_V1',
      ],
      'whatsapp.automation.enabled',
    );
    expect(f.txExecute).toHaveBeenCalledWith(expect.stringContaining("SET status = 'CANCELLED'"), [
      messageId,
    ]);
    expect(f.client.sendTemplate).not.toHaveBeenCalled();
  });

  it('sends manual templates independently of the automation toggle and omits absent body parameters', async () => {
    const f = fixture({ eventType: 'WHATSAPP_MANUAL_TEMPLATE_V1', enabled: false });
    await f.worker.processBatch();

    expect(f.deliveries.revealForActiveLease).toHaveBeenCalledWith(
      expect.anything(),
      deliveryId,
      expect.stringMatching(/^whatsapp:/),
    );
    expect(f.client.sendTemplate).toHaveBeenCalledOnce();
    expect(f.client.sendTemplate).toHaveBeenCalledWith({
      recipient: '+6281234567890',
      templateName: 'booking_confirmation',
      languageCode: 'id',
    });
    expect(f.txExecute).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'ACCEPTED'"),
      deliveryId,
      'wamid.test',
    );
  });

  it('enqueues a forfeiture notice only after the participant is actually FORFEITED and automation is enabled', async () => {
    const previousName = process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE;
    process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME = 'participant_forfeited';
    process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE = 'id';
    try {
      const f = fixture({ eventType: 'booking.participant.forfeited.v1', enabled: true });
      await f.worker.processBatch();

      expect(f.deliveries.revealForfeitedParticipantRecipient).toHaveBeenCalledWith(
        expect.anything(),
        messageId,
        expect.stringMatching(/^whatsapp:/),
      );
      expect(f.outbox.enqueue).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          deduplicationKey: 'whatsapp:participant-forfeited:33333333-3333-4333-8333-333333333333',
          eventType: 'WHATSAPP_AUTOMATIC_TEMPLATE_V1',
          aggregateType: 'BOOKING_PARTICIPANT',
          payload: { templateName: 'participant_forfeited', languageCode: 'id' },
        }),
      );
      expect(f.deliveries.createPending).toHaveBeenCalledWith(
        expect.anything(),
        '44444444-4444-4444-8444-444444444444',
        '+6281234567890',
      );
      expect(f.txExecute).toHaveBeenCalledWith(
        expect.stringContaining("SET status = 'PROCESSED'"),
        messageId,
        'booking.participant.forfeited.v1',
        expect.stringMatching(/^whatsapp:/),
      );
    } finally {
      if (previousName === undefined) delete process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME;
      else process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME = previousName;
      if (previousLanguage === undefined)
        delete process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE;
      else process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE = previousLanguage;
    }
  });

  it('does not enqueue a forfeiture notice while automation is OFF', async () => {
    const f = fixture({ eventType: 'booking.participant.forfeited.v1', enabled: false });
    await f.worker.processBatch();
    expect(f.outbox.enqueue).not.toHaveBeenCalled();
    expect(f.deliveries.createPending).not.toHaveBeenCalled();
    expect(f.execute).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'PROCESSED'"),
      messageId,
      'booking.participant.forfeited.v1',
      expect.stringMatching(/^whatsapp:/),
      'AUTOMATION_DISABLED',
    );
  });

  it('does not enqueue a forfeiture notice without an explicitly provisioned template', async () => {
    const previousName = process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE;
    delete process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME;
    delete process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE;
    try {
      const f = fixture({ eventType: 'booking.participant.forfeited.v1', enabled: true });
      await f.worker.processBatch();
      expect(f.outbox.enqueue).not.toHaveBeenCalled();
      expect(f.deliveries.revealForfeitedParticipantRecipient).not.toHaveBeenCalled();
      expect(f.execute).toHaveBeenCalledWith(
        expect.stringContaining("SET status = 'PROCESSED'"),
        messageId,
        'booking.participant.forfeited.v1',
        expect.stringMatching(/^whatsapp:/),
        'WHATSAPP_FORFEITURE_TEMPLATE_NOT_CONFIGURED',
      );
    } finally {
      if (previousName !== undefined) process.env.WHATSAPP_FORFEITURE_TEMPLATE_NAME = previousName;
      if (previousLanguage !== undefined)
        process.env.WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE = previousLanguage;
    }
  });

  it('dead-letters an expired provider call with unknown outcome instead of risking a duplicate send', async () => {
    const f = fixture();
    f.txQuery.mockImplementation(async (sql: string) =>
      sql.includes('SELECT message.id::text AS id, message.attempt_count')
        ? [
            {
              id: messageId,
              attempt_count: 3,
              event_type: 'WHATSAPP_MANUAL_TEMPLATE_V1',
              delivery_id: deliveryId,
              delivery_status: 'PROCESSING',
            },
          ]
        : sql.includes('UPDATE outbox_messages SET status = $2')
          ? [{ id: messageId }]
          : [],
    );
    f.query.mockResolvedValue([]);

    await f.worker.processBatch();

    expect(f.txQuery).toHaveBeenCalledWith(
      expect.stringContaining('message.lease_until <= NOW()'),
      [
        'WHATSAPP_AUTOMATIC_TEMPLATE_V1',
        'WHATSAPP_MANUAL_TEMPLATE_V1',
        'booking.participant.forfeited.v1',
        'BOOKING_CONFIRMED',
        'WHATSAPP_BOOKING_CONFIRMATION_V1',
        'WHATSAPP_BOOKING_SUMMARY_V1',
      ],
    );
    expect(f.txQuery).toHaveBeenCalledWith(
      expect.stringContaining('SET status = $2'),
      messageId,
      'DEAD_LETTER',
      'WHATSAPP_DELIVERY_OUTCOME_UNKNOWN',
    );
    expect(f.txExecute).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'FAILED'"),
      deliveryId,
    );
    expect(f.txExecute).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notification_delivery_attempts'),
      deliveryId,
      3,
      'WHATSAPP_DELIVERY_OUTCOME_UNKNOWN',
    );
    expect(f.client.sendTemplate).not.toHaveBeenCalled();
  });

  it('requeues an expired claim only when the recipient was still pending before provider send', async () => {
    const f = fixture();
    f.txQuery.mockImplementation(async (sql: string) =>
      sql.includes('SELECT message.id::text AS id, message.attempt_count')
        ? [
            {
              id: messageId,
              attempt_count: 1,
              event_type: 'WHATSAPP_AUTOMATIC_TEMPLATE_V1',
              delivery_id: deliveryId,
              delivery_status: 'PENDING',
            },
          ]
        : [],
    );
    f.query.mockResolvedValue([]);

    await f.worker.processBatch();

    expect(f.txQuery).toHaveBeenCalledWith(
      expect.stringContaining('SET status = $2'),
      messageId,
      'RETRY_WAIT',
      'WHATSAPP_DELIVERY_LEASE_EXPIRED_BEFORE_SEND',
    );
    expect(f.client.sendTemplate).not.toHaveBeenCalled();
  });

  it('retries a booking confirmation event when its approved template is not configured', async () => {
    const previousName = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
    delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
    delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
    try {
      const f = fixture({ eventType: 'BOOKING_CONFIRMED' });
      await f.worker.processBatch();

      expect(f.outbox.enqueue).not.toHaveBeenCalled();
      expect(f.txExecute).toHaveBeenCalledWith(
        expect.stringContaining('last_error = $5'),
        messageId,
        expect.stringMatching(/^whatsapp:/),
        'RETRY_WAIT',
        expect.any(Number),
        'WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NOT_CONFIGURED',
        false,
      );
    } finally {
      if (previousName !== undefined)
        process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME = previousName;
      if (previousLanguage !== undefined)
        process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE = previousLanguage;
    }
  });

  it('fans BOOKING_CONFIRMED out to each active participant with a private recipient payload', async () => {
    const previousName = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
    process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME = 'booking_confirmation';
    process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE = 'id';
    const f = fixture({ eventType: 'BOOKING_CONFIRMED' });
    f.txQuery.mockImplementation(async (sql: string) =>
      sql.includes('FROM booking_participants participant')
        ? Array.from({ length: 5 }, (_, index) => ({
            id: `33333333-3333-4333-8333-33333333333${index}`,
            participant_id: `33333333-3333-4333-8333-33333333333${index}`,
            phone_ciphertext: index === 4 ? null : 'encrypted-shared-recipient',
          }))
        : [],
    );

    try {
      await f.worker.processBatch();

      expect(f.outbox.enqueue).toHaveBeenCalledTimes(5);
      expect(f.outbox.enqueue).toHaveBeenNthCalledWith(
        1,
        expect.anything(),
        expect.objectContaining({
          deduplicationKey: expect.stringContaining('booking-confirmed:' + messageId),
          eventType: 'WHATSAPP_BOOKING_CONFIRMATION_V1',
          aggregateType: 'BOOKING_PARTICIPANT',
          payload: {
            templateName: 'booking_confirmation',
            languageCode: 'id',
            notificationKind: 'BOOKING_CONFIRMED',
          },
        }),
      );
      expect(f.deliveries.createPending).toHaveBeenCalledTimes(4);
      expect(f.deliveries.createPending).toHaveBeenNthCalledWith(
        1,
        expect.anything(),
        '44444444-4444-4444-8444-444444444444',
        'encrypted-shared-recipient',
      );
      expect(f.txExecute).toHaveBeenCalledWith(
        expect.stringContaining("SET status = 'DEAD_LETTER'"),
        '44444444-4444-4444-8444-444444444444',
      );
      expect(f.txExecute).toHaveBeenCalledWith(
        expect.stringContaining("SET status = 'PROCESSED'"),
        messageId,
        'BOOKING_CONFIRMED',
        expect.stringMatching(/^whatsapp:/),
      );
      expect(f.client.sendTemplate).not.toHaveBeenCalled();
    } finally {
      if (previousName === undefined)
        delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
      else process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME = previousName;
      if (previousLanguage === undefined)
        delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
      else process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE = previousLanguage;
    }
  });

  it('builds booking confirmation parameters only for the recipient participant', async () => {
    const f = fixture({ eventType: 'WHATSAPP_BOOKING_CONFIRMATION_V1' });
    await f.worker.processBatch();

    expect(f.client.sendTemplate).toHaveBeenCalledWith({
      recipient: '+6281234567890',
      templateName: 'booking_confirmation',
      languageCode: 'id',
      bodyParameters: ['Participant One', 'BKG-ONE', 'Trip One', 'DEP-ONE', 'P-ONE'],
    });
  });

  it('creates a separate encrypted Booker summary even when the Booker shares a participant phone', async () => {
    const previousName = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
    process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME = 'booking_confirmation';
    process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE = 'id';
    const f = fixture({ eventType: 'BOOKING_CONFIRMED' });
    f.txQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM booking_participants participant')) {
        return [
          {
            participant_id: '33333333-3333-4333-8333-333333333333',
            phone_ciphertext: 'encrypted-same-phone',
          },
        ];
      }
      if (sql.includes('FROM bookings booking') && sql.includes('booker.phone')) {
        return [{ booker_id: '55555555-5555-4555-8555-555555555555', phone: '+6281234567890' }];
      }
      return [];
    });
    try {
      await f.worker.processBatch();
      expect(f.outbox.enqueue).toHaveBeenCalledTimes(2);
      expect(f.outbox.enqueue).toHaveBeenNthCalledWith(
        2,
        expect.anything(),
        expect.objectContaining({
          deduplicationKey: expect.stringContaining('booking-summary:' + messageId),
          eventType: 'WHATSAPP_BOOKING_SUMMARY_V1',
          aggregateType: 'BOOKING',
          payload: { notificationKind: 'BOOKING_SUMMARY' },
        }),
      );
      expect(f.deliveries.createPending).toHaveBeenCalledTimes(2);
      expect(f.deliveries.createPending).toHaveBeenNthCalledWith(
        2,
        expect.anything(),
        '44444444-4444-4444-8444-444444444444',
        '+6281234567890',
      );
      const summaryPayload = f.outbox.enqueue.mock.calls[1]?.[1]?.payload;
      expect(JSON.stringify(summaryPayload)).not.toContain('+6281234567890');
      expect(JSON.stringify(summaryPayload)).not.toContain('P-ONE');
    } finally {
      if (previousName === undefined)
        delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME;
      else process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME = previousName;
      if (previousLanguage === undefined)
        delete process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE;
      else process.env.WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE = previousLanguage;
    }
  });

  it('sends a Booker summary without participant references', async () => {
    const previousName = process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME;
    const previousLanguage = process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE;
    process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME = 'booking_summary';
    process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE = 'id';
    const f = fixture({ eventType: 'WHATSAPP_BOOKING_SUMMARY_V1' });
    try {
      await f.worker.processBatch();
      expect(f.client.sendTemplate).toHaveBeenCalledWith({
        recipient: '+6281234567890',
        templateName: 'booking_summary',
        languageCode: 'id',
        bodyParameters: ['BKG-ONE', 'Trip One', 'DEP-ONE', '2', 'Terkonfirmasi'],
      });
    } finally {
      if (previousName === undefined) delete process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME;
      else process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME = previousName;
      if (previousLanguage === undefined)
        delete process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE;
      else process.env.WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE = previousLanguage;
    }
  });

  it('consumes a booking confirmation event without fan-out when automation is OFF', async () => {
    const f = fixture({ eventType: 'BOOKING_CONFIRMED', enabled: false });
    await f.worker.processBatch();

    expect(f.outbox.enqueue).not.toHaveBeenCalled();
    expect(f.deliveries.createPending).not.toHaveBeenCalled();
    expect(f.execute).toHaveBeenCalledWith(
      expect.stringContaining('last_error = $4'),
      messageId,
      'BOOKING_CONFIRMED',
      expect.stringMatching(/^whatsapp:/),
      'AUTOMATION_DISABLED',
    );
  });
});
