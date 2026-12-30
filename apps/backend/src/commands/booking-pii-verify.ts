import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createDatabaseClient } from '@zirocraft/database';
import {
  ParticipantPiiEncryptionService,
  type ParticipantPiiPurpose,
} from '../modules/booking/security/participant-pii-encryption.service.js';

config({ path: resolve(import.meta.dirname, '../../../.env') });

const BATCH_SIZE = 250;

type VerifyField = {
  source: string | null;
  ciphertext: string | null;
  purpose: ParticipantPiiPurpose;
};

type VerificationCounts = {
  rows: number;
  fieldsChecked: number;
  missingCiphertext: number;
  decryptFailures: number;
  mismatches: number;
};

function verifyField(
  field: VerifyField,
  pii: ParticipantPiiEncryptionService,
  counts: VerificationCounts,
): void {
  if (field.source !== null && field.ciphertext === null) {
    counts.missingCiphertext += 1;
    return;
  }
  if (field.ciphertext === null) return;
  try {
    const plaintext = pii.decrypt(field.ciphertext, field.purpose);
    counts.fieldsChecked += 1;
    if (field.source !== null && plaintext !== field.source) counts.mismatches += 1;
  } catch {
    counts.decryptFailures += 1;
  }
}

async function verifyBookers(
  db: ReturnType<typeof createDatabaseClient>,
  pii: ParticipantPiiEncryptionService,
): Promise<VerificationCounts> {
  const counts: VerificationCounts = {
    rows: 0,
    fieldsChecked: 0,
    missingCiphertext: 0,
    decryptFailures: 0,
    mismatches: 0,
  };
  let cursor = '';
  while (true) {
    const rows = await db.$queryRaw<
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
      SELECT id::text AS id, full_name, email, phone,
        full_name_ciphertext, email_ciphertext, phone_ciphertext
      FROM bookers WHERE id::text > ${cursor}
      ORDER BY id LIMIT ${BATCH_SIZE}
    `;
    if (rows.length === 0) break;
    for (const row of rows) {
      counts.rows += 1;
      verifyField(
        { source: row.full_name, ciphertext: row.full_name_ciphertext, purpose: 'BOOKER_NAME' },
        pii,
        counts,
      );
      verifyField(
        { source: row.email, ciphertext: row.email_ciphertext, purpose: 'BOOKER_EMAIL' },
        pii,
        counts,
      );
      verifyField(
        { source: row.phone, ciphertext: row.phone_ciphertext, purpose: 'BOOKER_PHONE' },
        pii,
        counts,
      );
    }
    cursor = rows[rows.length - 1]!.id;
  }
  return counts;
}

async function verifyParticipants(
  db: ReturnType<typeof createDatabaseClient>,
  pii: ParticipantPiiEncryptionService,
): Promise<VerificationCounts> {
  const counts: VerificationCounts = {
    rows: 0,
    fieldsChecked: 0,
    missingCiphertext: 0,
    decryptFailures: 0,
    mismatches: 0,
  };
  let cursor = '';
  while (true) {
    const rows = await db.$queryRaw<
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
      FROM booking_participants WHERE id::text > ${cursor}
      ORDER BY id LIMIT ${BATCH_SIZE}
    `;
    if (rows.length === 0) break;
    for (const row of rows) {
      counts.rows += 1;
      verifyField(
        {
          source: row.full_name,
          ciphertext: row.full_name_ciphertext,
          purpose: 'PARTICIPANT_NAME',
        },
        pii,
        counts,
      );
      verifyField(
        {
          source: row.date_of_birth,
          ciphertext: row.date_of_birth_ciphertext,
          purpose: 'PARTICIPANT_DATE_OF_BIRTH',
        },
        pii,
        counts,
      );
      verifyField(
        {
          source: row.gender_code,
          ciphertext: row.gender_code_ciphertext,
          purpose: 'PARTICIPANT_GENDER',
        },
        pii,
        counts,
      );
      verifyField(
        {
          source: row.emergency_contact_name,
          ciphertext: row.emergency_contact_name_ciphertext,
          purpose: 'EMERGENCY_CONTACT_NAME',
        },
        pii,
        counts,
      );
      verifyField(
        {
          source: row.emergency_contact_phone,
          ciphertext: row.emergency_contact_phone_ciphertext,
          purpose: 'EMERGENCY_CONTACT_PHONE',
        },
        pii,
        counts,
      );
      verifyField(
        {
          source: row.emergency_contact_relationship,
          ciphertext: row.emergency_contact_relationship_ciphertext,
          purpose: 'EMERGENCY_CONTACT_RELATIONSHIP',
        },
        pii,
        counts,
      );
      verifyField(
        {
          source: row.special_notes,
          ciphertext: row.special_notes_ciphertext,
          purpose: 'PARTICIPANT_SPECIAL_NOTES',
        },
        pii,
        counts,
      );
    }
    cursor = rows[rows.length - 1]!.id;
  }
  return counts;
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL_REQUIRED');
  const pii = new ParticipantPiiEncryptionService();
  const db = createDatabaseClient(connectionString);
  try {
    await db.$connect();
    const bookers = await verifyBookers(db, pii);
    const participants = await verifyParticipants(db, pii);
    const failures =
      bookers.missingCiphertext +
      bookers.decryptFailures +
      bookers.mismatches +
      participants.missingCiphertext +
      participants.decryptFailures +
      participants.mismatches;
    process.stdout.write(
      JSON.stringify({
        bookers,
        participants,
        passed: failures === 0,
        plaintextPreserved: true,
        piiValuesLogged: false,
      }) + '\n',
    );
    if (failures > 0) process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

void main().catch((error) => {
  process.stderr.write(
    (error instanceof Error ? error.message : 'BOOKING_PII_VERIFY_FAILED') + '\n',
  );
  process.exitCode = 1;
});
