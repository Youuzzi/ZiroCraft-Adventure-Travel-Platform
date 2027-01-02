import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createDatabaseClient } from '@zirocraft/database';
import { ParticipantPiiEncryptionService } from '../modules/booking/security/participant-pii-encryption.service.js';

config({ path: resolve(import.meta.dirname, '../../../.env') });

const BATCH_SIZE = 100;

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL_REQUIRED');
  const pii = new ParticipantPiiEncryptionService();
  const db = createDatabaseClient(connectionString);
  let encrypted = 0;
  try {
    await db.$connect();
    const inconsistent = await db.$queryRaw<Array<{ count: bigint }>>`
      SELECT count(*)::bigint AS count FROM booking_participants
      WHERE hiking_booking_code IS NOT NULL AND hiking_booking_code_ciphertext IS NOT NULL
    `;
    if ((inconsistent[0]?.count ?? 0n) > 0n)
      throw new Error('PARTICIPANT_PERMIT_CODE_STORAGE_INCONSISTENT');
    while (true) {
      const processed = await db.$transaction(
        async (tx) => {
          const rows = await tx.$queryRaw<Array<{ id: string; code: string }>>`
          SELECT id::text AS id, hiking_booking_code AS code FROM booking_participants
          WHERE hiking_booking_code IS NOT NULL AND hiking_booking_code_ciphertext IS NULL
          ORDER BY id LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED
        `;
          for (const row of rows) {
            if (
              typeof row.code !== 'string' ||
              row.code.trim().length === 0 ||
              row.code.length > 100
            )
              throw new Error('PARTICIPANT_PERMIT_CODE_LEGACY_VALUE_INVALID');
            const ciphertext = pii.encrypt(row.code, 'PERMIT_CODE');
            const updated = await tx.$queryRaw<Array<{ id: string }>>`
            UPDATE booking_participants SET hiking_booking_code_ciphertext = ${ciphertext},
              hiking_booking_code = NULL, updated_at = clock_timestamp()
            WHERE id = ${row.id}::uuid AND hiking_booking_code = ${row.code}
              AND hiking_booking_code_ciphertext IS NULL RETURNING id::text AS id
          `;
            if (updated.length !== 1) throw new Error('PARTICIPANT_PERMIT_CODE_BACKFILL_CONFLICT');
          }
          return rows.length;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );
      encrypted += processed;
      if (processed === 0) break;
    }
    const remaining = await db.$queryRaw<Array<{ count: bigint }>>`
      SELECT count(*)::bigint AS count FROM booking_participants WHERE hiking_booking_code IS NOT NULL
    `;
    if ((remaining[0]?.count ?? 0n) !== 0n)
      throw new Error('PARTICIPANT_PERMIT_CODE_BACKFILL_INCOMPLETE');
  } finally {
    await db.$disconnect();
  }
  process.stdout.write(JSON.stringify({ encrypted, plaintextRemaining: 0 }) + '\n');
}
void main().catch((error) => {
  process.stderr.write(
    (error instanceof Error ? error.message : 'PARTICIPANT_PERMIT_CODE_BACKFILL_FAILED') + '\n',
  );
  process.exitCode = 1;
});
