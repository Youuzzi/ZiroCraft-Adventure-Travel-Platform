import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createDatabaseClient } from '@zirocraft/database';
import {
  ParticipantPiiEncryptionService,
  type ParticipantPiiPurpose,
} from '../modules/booking/security/participant-pii-encryption.service.js';

config({ path: resolve(import.meta.dirname, '../../../.env') });

const BATCH_SIZE = 100;

type FieldPair = {
  source: string | null;
  ciphertext: string | null;
  purpose: ParticipantPiiPurpose;
};

function protectField(field: FieldPair, pii: ParticipantPiiEncryptionService): string | null {
  if (field.source === null) {
    if (field.ciphertext !== null) pii.decrypt(field.ciphertext, field.purpose);
    return field.ciphertext;
  }
  if (field.source.length === 0) throw new Error('BOOKING_PII_LEGACY_VALUE_EMPTY');
  if (field.ciphertext !== null) {
    if (pii.decrypt(field.ciphertext, field.purpose) !== field.source) {
      throw new Error('BOOKING_PII_CIPHERTEXT_MISMATCH');
    }
    return field.ciphertext;
  }
  return pii.encrypt(field.source, field.purpose);
}

async function backfillBookers(
  db: ReturnType<typeof createDatabaseClient>,
  pii: ParticipantPiiEncryptionService,
): Promise<number> {
  let processed = 0;
  while (true) {
    const count = await db.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{
            id: string;
            full_name: string | null;
            email: string | null;
            phone: string | null;
            full_name_ciphertext: string | null;
            email_ciphertext: string | null;
            phone_ciphertext: string | null;
          }>
        >`
        SELECT id::text AS id, full_name, email, phone, full_name_ciphertext, email_ciphertext, phone_ciphertext
        FROM bookers
        WHERE (full_name IS NOT NULL AND full_name_ciphertext IS NULL)
          OR (email IS NOT NULL AND email_ciphertext IS NULL)
          OR (phone IS NOT NULL AND phone_ciphertext IS NULL)
        ORDER BY id LIMIT ${BATCH_SIZE} FOR UPDATE
      `;
        for (const row of rows) {
          const fullName = protectField(
            { source: row.full_name, ciphertext: row.full_name_ciphertext, purpose: 'BOOKER_NAME' },
            pii,
          );
          const email = protectField(
            { source: row.email, ciphertext: row.email_ciphertext, purpose: 'BOOKER_EMAIL' },
            pii,
          );
          const phone = protectField(
            { source: row.phone, ciphertext: row.phone_ciphertext, purpose: 'BOOKER_PHONE' },
            pii,
          );
          await tx.$executeRaw`
          UPDATE bookers SET full_name_ciphertext = ${fullName}, email_ciphertext = ${email}, phone_ciphertext = ${phone}
          WHERE id = ${row.id}::uuid
        `;
        }
        return rows.length;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    processed += count;
    if (count === 0) break;
  }
  return processed;
}

async function backfillParticipants(
  db: ReturnType<typeof createDatabaseClient>,
  pii: ParticipantPiiEncryptionService,
): Promise<number> {
  let processed = 0;
  while (true) {
    const count = await db.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{
            id: string;
            full_name: string | null;
            date_of_birth: string | null;
            gender_code: string | null;
            emergency_contact_name: string | null;
            emergency_contact_phone: string | null;
            emergency_contact_relationship: string | null;
            special_notes: string | null;
            full_name_ciphertext: string | null;
            date_of_birth_ciphertext: string | null;
            gender_code_ciphertext: string | null;
            emergency_contact_name_ciphertext: string | null;
            emergency_contact_phone_ciphertext: string | null;
            emergency_contact_relationship_ciphertext: string | null;
            special_notes_ciphertext: string | null;
          }>
        >`
        SELECT id::text AS id, full_name,
          CASE WHEN date_of_birth IS NULL THEN NULL ELSE to_char(date_of_birth, 'YYYY-MM-DD') END AS date_of_birth,
          gender_code, emergency_contact_name, emergency_contact_phone, emergency_contact_relationship, special_notes,
          full_name_ciphertext, date_of_birth_ciphertext, gender_code_ciphertext, emergency_contact_name_ciphertext,
          emergency_contact_phone_ciphertext, emergency_contact_relationship_ciphertext, special_notes_ciphertext
        FROM booking_participants
        WHERE (full_name IS NOT NULL AND full_name_ciphertext IS NULL)
          OR (date_of_birth IS NOT NULL AND date_of_birth_ciphertext IS NULL)
          OR (gender_code IS NOT NULL AND gender_code_ciphertext IS NULL)
          OR (emergency_contact_name IS NOT NULL AND emergency_contact_name_ciphertext IS NULL)
          OR (emergency_contact_phone IS NOT NULL AND emergency_contact_phone_ciphertext IS NULL)
          OR (emergency_contact_relationship IS NOT NULL AND emergency_contact_relationship_ciphertext IS NULL)
          OR (special_notes IS NOT NULL AND special_notes_ciphertext IS NULL)
        ORDER BY id LIMIT ${BATCH_SIZE} FOR UPDATE
      `;
        for (const row of rows) {
          const fullName = protectField(
            {
              source: row.full_name,
              ciphertext: row.full_name_ciphertext,
              purpose: 'PARTICIPANT_NAME',
            },
            pii,
          );
          const dateOfBirth = protectField(
            {
              source: row.date_of_birth,
              ciphertext: row.date_of_birth_ciphertext,
              purpose: 'PARTICIPANT_DATE_OF_BIRTH',
            },
            pii,
          );
          const genderCode = protectField(
            {
              source: row.gender_code,
              ciphertext: row.gender_code_ciphertext,
              purpose: 'PARTICIPANT_GENDER',
            },
            pii,
          );
          const emergencyName = protectField(
            {
              source: row.emergency_contact_name,
              ciphertext: row.emergency_contact_name_ciphertext,
              purpose: 'EMERGENCY_CONTACT_NAME',
            },
            pii,
          );
          const emergencyPhone = protectField(
            {
              source: row.emergency_contact_phone,
              ciphertext: row.emergency_contact_phone_ciphertext,
              purpose: 'EMERGENCY_CONTACT_PHONE',
            },
            pii,
          );
          const emergencyRelationship = protectField(
            {
              source: row.emergency_contact_relationship,
              ciphertext: row.emergency_contact_relationship_ciphertext,
              purpose: 'EMERGENCY_CONTACT_RELATIONSHIP',
            },
            pii,
          );
          const specialNotes = protectField(
            {
              source: row.special_notes,
              ciphertext: row.special_notes_ciphertext,
              purpose: 'PARTICIPANT_SPECIAL_NOTES',
            },
            pii,
          );
          await tx.$executeRaw`
          UPDATE booking_participants SET
            full_name_ciphertext = ${fullName},
            date_of_birth_ciphertext = ${dateOfBirth},
            gender_code_ciphertext = ${genderCode},
            emergency_contact_name_ciphertext = ${emergencyName},
            emergency_contact_phone_ciphertext = ${emergencyPhone},
            emergency_contact_relationship_ciphertext = ${emergencyRelationship},
            special_notes_ciphertext = ${specialNotes},
            updated_at = clock_timestamp()
          WHERE id = ${row.id}::uuid
        `;
        }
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
  const db = createDatabaseClient(connectionString);
  try {
    await db.$connect();
    const bookersProcessed = await backfillBookers(db, pii);
    const participantsProcessed = await backfillParticipants(db, pii);
    const incomplete = await db.$queryRaw<Array<{ bookers: bigint; participants: bigint }>>`
      SELECT
        (SELECT count(*) FROM bookers WHERE
          (full_name IS NOT NULL AND full_name_ciphertext IS NULL)
          OR (email IS NOT NULL AND email_ciphertext IS NULL)
          OR (phone IS NOT NULL AND phone_ciphertext IS NULL))::bigint AS bookers,
        (SELECT count(*) FROM booking_participants WHERE
          (full_name IS NOT NULL AND full_name_ciphertext IS NULL)
          OR (date_of_birth IS NOT NULL AND date_of_birth_ciphertext IS NULL)
          OR (gender_code IS NOT NULL AND gender_code_ciphertext IS NULL)
          OR (emergency_contact_name IS NOT NULL AND emergency_contact_name_ciphertext IS NULL)
          OR (emergency_contact_phone IS NOT NULL AND emergency_contact_phone_ciphertext IS NULL)
          OR (emergency_contact_relationship IS NOT NULL AND emergency_contact_relationship_ciphertext IS NULL)
          OR (special_notes IS NOT NULL AND special_notes_ciphertext IS NULL))::bigint AS participants
    `;
    if ((incomplete[0]?.bookers ?? 0n) !== 0n || (incomplete[0]?.participants ?? 0n) !== 0n) {
      throw new Error('BOOKING_PII_BACKFILL_INCOMPLETE');
    }
    process.stdout.write(
      JSON.stringify({
        bookersProcessed,
        participantsProcessed,
        plaintextPreserved: true,
        piiValuesLogged: false,
      }) + '\n',
    );
  } finally {
    await db.$disconnect();
  }
}

void main().catch((error) => {
  process.stderr.write(
    (error instanceof Error ? error.message : 'BOOKING_PII_BACKFILL_FAILED') + '\n',
  );
  process.exitCode = 1;
});
