import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createDatabaseClient } from '@zirocraft/database';
import { BookingPiiNameSearchService } from '../modules/booking/security/booking-pii-name-search.service.js';
import { ParticipantPiiEncryptionService } from '../modules/booking/security/participant-pii-encryption.service.js';

config({ path: resolve(import.meta.dirname, '../../../.env') });

const BATCH_SIZE = 100;
const FIRST_UUID = '00000000-0000-0000-0000-000000000000';

type NameRow = { id: string; ciphertext: string };

async function replaceTokens(
  execute: ReturnType<typeof createDatabaseClient>['$executeRawUnsafe'],
  table: 'booker_name_search_tokens' | 'participant_name_search_tokens',
  subjectId: string,
  keyVersion: string,
  gramSize: number,
  tokens: Buffer[],
): Promise<void> {
  await execute(
    `DELETE FROM ${table} WHERE subject_id = $1::uuid AND key_version = $2`,
    subjectId,
    keyVersion,
  );
  if (tokens.length === 0) return;
  const values = tokens
    .map((_, index) => `($1::uuid, $2, $3::smallint, $${index + 4}::bytea)`)
    .join(', ');
  await execute(
    `INSERT INTO ${table} (subject_id, key_version, gram_size, token_hash) VALUES ${values} ON CONFLICT DO NOTHING`,
    subjectId,
    keyVersion,
    gramSize,
    ...tokens,
  );
}

async function backfillTable(
  db: ReturnType<typeof createDatabaseClient>,
  pii: ParticipantPiiEncryptionService,
  search: BookingPiiNameSearchService,
  table: 'bookers' | 'booking_participants',
  tokenTable: 'booker_name_search_tokens' | 'participant_name_search_tokens',
  purpose: 'BOOKER_NAME' | 'PARTICIPANT_NAME',
): Promise<number> {
  let cursor = FIRST_UUID;
  let processed = 0;
  const keyVersion = search.activeKeyVersion();
  while (true) {
    const count = await db.$transaction(
      async (tx) => {
        const rows = await tx.$queryRawUnsafe<NameRow[]>(
          `SELECT id::text AS id, full_name_ciphertext AS ciphertext
           FROM ${table}
           WHERE id > $1::uuid AND full_name_ciphertext IS NOT NULL
           ORDER BY id
           LIMIT $2
           FOR UPDATE`,
          cursor,
          BATCH_SIZE,
        );
        for (const row of rows) {
          const name = pii.decrypt(row.ciphertext, purpose);
          const result = search.createNameTokens(name, purpose, keyVersion);
          await replaceTokens(
            tx.$executeRawUnsafe.bind(tx),
            tokenTable,
            row.id,
            keyVersion,
            result.gramSize,
            result.tokens,
          );
          const stored = await tx.$queryRawUnsafe<Array<{ token_hash: Buffer }>>(
            `SELECT token_hash FROM ${tokenTable}
             WHERE subject_id = $1::uuid AND key_version = $2 AND gram_size = $3
             ORDER BY token_hash`,
            row.id,
            keyVersion,
            result.gramSize,
          );
          const expectedHashes = result.tokens.map((token) => token.toString('hex')).sort();
          const storedHashes = stored.map((token) => token.token_hash.toString('hex')).sort();
          if (JSON.stringify(storedHashes) !== JSON.stringify(expectedHashes)) {
            throw new Error('BOOKING_PII_NAME_SEARCH_TOKEN_VERIFY_FAILED');
          }
        }
        if (rows.length > 0) cursor = rows[rows.length - 1]!.id;
        return rows.length;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    processed += count;
    if (count === 0) break;
  }
  return processed;
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL_REQUIRED');
  const pii = new ParticipantPiiEncryptionService();
  const search = new BookingPiiNameSearchService();
  const db = createDatabaseClient(connectionString);
  try {
    await db.$connect();
    const keyVersion = search.activeKeyVersion();
    const missingCiphertext = await db.$queryRaw<Array<{ bookers: bigint; participants: bigint }>> `
      SELECT
        (SELECT count(*) FROM bookers WHERE full_name IS NOT NULL AND full_name_ciphertext IS NULL)::bigint AS bookers,
        (SELECT count(*) FROM booking_participants WHERE full_name IS NOT NULL AND full_name_ciphertext IS NULL)::bigint AS participants
    `;
    if (
      (missingCiphertext[0]?.bookers ?? 0n) > 0n ||
      (missingCiphertext[0]?.participants ?? 0n) > 0n
    ) {
      throw new Error('BOOKING_PII_NAME_SEARCH_CIPHERTEXT_INCOMPLETE');
    }
    const bookersProcessed = await backfillTable(
      db,
      pii,
      search,
      'bookers',
      'booker_name_search_tokens',
      'BOOKER_NAME',
    );
    const participantsProcessed = await backfillTable(
      db,
      pii,
      search,
      'booking_participants',
      'participant_name_search_tokens',
      'PARTICIPANT_NAME',
    );
    process.stdout.write(
      JSON.stringify({
        keyVersion,
        bookersProcessed,
        participantsProcessed,
        plaintextNamesLogged: false,
        ciphertextSourceOnly: true,
      }) + '\n',
    );
  } finally {
    await db.$disconnect();
  }
}

void main().catch((error) => {
  process.stderr.write(
    (error instanceof Error ? error.message : 'BOOKING_PII_NAME_SEARCH_BACKFILL_FAILED') + '\\n',
  );
  process.exitCode = 1;
});
