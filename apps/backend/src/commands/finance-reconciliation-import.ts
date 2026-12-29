import 'dotenv/config';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDatabaseClient } from '@zirocraft/database';
import { AuditService } from '../modules/identity-access/audit/audit.service.js';

const sourceColumns = {
  PAYMENT_TRANSACTION: 'payment_transaction_id',
  REFUND_PAYOUT: 'refund_payout_id',
  REFUND_PAYOUT_EXCEPTION: 'refund_payout_exception_id',
  PAYMENT_EXCEPTION_RETURN: 'payment_exception_resolution_id',
} as const;

type SourceType = keyof typeof sourceColumns;
interface ImportRowInput {
  rowReference: string;
  sourceType: SourceType;
  sourceId: string;
  statementProvider: string;
  settlementAccountReference: string;
  statementLineReference: string;
  reconciledAmount: string;
  currency: string;
  reconciledAt: string;
}
interface ImportBatchInput {
  batchReference: string;
  rows: ImportRowInput[];
}
interface NormalizedImportRow extends ImportRowInput {
  statementProvider: string;
  settlementAccountReference: string;
  statementLineReference: string;
  currency: string;
  reconciledAt: string;
  importPayloadHash: string;
  idempotencyKey: string;
}
interface IdempotencyRow {
  id: string;
  request_hash: string;
  response_reference: string;
}
interface ImportedResult {
  id: string;
  replayed: boolean;
}

const audit = new AuditService();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const amountPattern = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/;

function requireText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string') throw new Error(`Invalid ${field}`);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) throw new Error(`Invalid ${field}`);
  return normalized;
}

function normalizeRow(
  input: ImportRowInput,
  batchReference: string,
  workloadId: string,
): NormalizedImportRow {
  if (!input || typeof input !== 'object') throw new Error('Invalid import row');
  if (!Object.prototype.hasOwnProperty.call(sourceColumns, input.sourceType))
    throw new Error('Unsupported sourceType');
  const sourceId = requireText(input.sourceId, 'sourceId', 36);
  if (!uuidPattern.test(sourceId)) throw new Error('Invalid sourceId');
  const statementProvider = requireText(
    input.statementProvider,
    'statementProvider',
    80,
  ).toUpperCase();
  const settlementAccountReference = requireText(
    input.settlementAccountReference,
    'settlementAccountReference',
    180,
  );
  const statementLineReference = requireText(
    input.statementLineReference,
    'statementLineReference',
    180,
  );
  const reconciledAmount = requireText(input.reconciledAmount, 'reconciledAmount', 32);
  if (!amountPattern.test(reconciledAmount)) throw new Error('Invalid reconciledAmount');
  const currency = requireText(input.currency, 'currency', 3).toUpperCase();
  const [wholeAmount, fractionalAmount = ''] = reconciledAmount.split('.');
  const canonicalAmount = `${wholeAmount}.${fractionalAmount.padEnd(2, '0')}`;
  const amountMinor =
    BigInt(wholeAmount ?? '0') * 100n + BigInt(fractionalAmount.padEnd(2, '0') || '0');
  const reconciledAtDate = new Date(input.reconciledAt);
  const rowReference = requireText(input.rowReference, 'rowReference', 180);

  if (
    !/^[A-Z0-9._-]{2,80}$/.test(statementProvider) ||
    settlementAccountReference.length < 2 ||
    statementLineReference.length < 2 ||
    amountMinor <= 0n ||
    currency !== 'IDR' ||
    !Number.isFinite(reconciledAtDate.getTime()) ||
    reconciledAtDate.getTime() > Date.now()
  ) {
    throw new Error(`Invalid canonical fields for row ${rowReference}`);
  }

  const canonical = {
    workloadId,
    batchReference,
    rowReference,
    sourceType: input.sourceType,
    sourceId,
    statementProvider,
    settlementAccountReference,
    statementLineReference,
    reconciledAmount: canonicalAmount,
    currency,
    reconciledAt: reconciledAtDate.toISOString(),
  };
  const importPayloadHash = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  const idempotencyKey = createHash('sha256')
    .update(`${workloadId}\u0000${batchReference}\u0000${rowReference}`)
    .digest('hex');

  return {
    rowReference,
    sourceType: input.sourceType,
    sourceId,
    statementProvider,
    settlementAccountReference,
    statementLineReference,
    reconciledAmount: canonical.reconciledAmount,
    currency,
    reconciledAt: canonical.reconciledAt,
    importPayloadHash,
    idempotencyKey,
  };
}

async function importRow(
  db: ReturnType<typeof createDatabaseClient>,
  workloadId: string,
  batchReference: string,
  row: NormalizedImportRow,
): Promise<ImportedResult> {
  return db.$transaction(async (tx) => {
    const scope = 'finance.reconciliation.import';
    const existing = await tx.$queryRaw<IdempotencyRow[]>`
      SELECT id, request_hash, response_reference
      FROM idempotency_records
      WHERE scope = ${scope} AND idempotency_key = ${row.idempotencyKey}
    `;
    if (existing[0]) {
      if (existing[0].request_hash !== row.importPayloadHash) {
        throw new Error(`IDEMPOTENCY_CONFLICT for row ${row.rowReference}`);
      }
      const replay = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM reconciliation_records WHERE id = ${existing[0].response_reference}::uuid
      `;
      if (!replay[0]) throw new Error('IDEMPOTENCY_REFERENCE_MISSING');
      await recordImportAudit(tx, workloadId, batchReference, row, replay[0].id, true);
      return { id: replay[0].id, replayed: true };
    }

    const idempotencyId = randomUUID();
    const recordId = randomUUID();
    const inserted = await tx.$queryRaw<Array<{ id: string }>>`
      INSERT INTO idempotency_records (id, scope, idempotency_key, request_hash, response_reference)
      VALUES (${idempotencyId}::uuid, ${scope}, ${row.idempotencyKey},
              ${row.importPayloadHash}, ${recordId}::uuid)
      ON CONFLICT (scope, idempotency_key) DO NOTHING
      RETURNING id
    `;
    if (!inserted[0]) {
      const raced = await tx.$queryRaw<IdempotencyRow[]>`
        SELECT id, request_hash, response_reference
        FROM idempotency_records
        WHERE scope = ${scope} AND idempotency_key = ${row.idempotencyKey}
      `;
      if (!raced[0] || raced[0].request_hash !== row.importPayloadHash) {
        throw new Error(`IDEMPOTENCY_CONFLICT for row ${row.rowReference}`);
      }
      const replay = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM reconciliation_records WHERE id = ${raced[0].response_reference}::uuid
      `;
      if (!replay[0]) throw new Error('IDEMPOTENCY_REFERENCE_MISSING');
      await recordImportAudit(tx, workloadId, batchReference, row, replay[0].id, true);
      return { id: replay[0].id, replayed: true };
    }

    await tx.$queryRaw`
      SELECT
        set_config('app.finance_import_workload_id', ${workloadId}, true),
        set_config('app.finance_import_batch_reference', ${batchReference}, true),
        set_config('app.finance_import_row_reference', ${row.rowReference}, true),
        set_config('app.finance_import_payload_hash', ${row.importPayloadHash}, true)
    `;

    const sourceColumn = sourceColumns[row.sourceType];
    const sql = `INSERT INTO reconciliation_records (
        id, source_type, ${sourceColumn}, statement_provider, settlement_account_reference,
        statement_line_reference, reconciled_amount, currency, reconciled_at, reference_note,
        creation_channel, reconciled_by_user_id, import_batch_reference, import_row_reference,
        import_payload_hash, created_by_workload_id, idempotency_record_id
      ) VALUES (
        $1::uuid, $2, $3::uuid, $4, $5, $6, $7::numeric, $8, $9::timestamptz, NULL,
        'SYSTEM_IMPORT', NULL, $10, $11, $12, $13, $14::uuid
      )`;
    await tx.$executeRawUnsafe(
      sql,
      recordId,
      row.sourceType,
      row.sourceId,
      row.statementProvider,
      row.settlementAccountReference,
      row.statementLineReference,
      row.reconciledAmount,
      row.currency,
      row.reconciledAt,
      batchReference,
      row.rowReference,
      row.importPayloadHash,
      workloadId,
      idempotencyId,
    );
    await recordImportAudit(tx, workloadId, batchReference, row, recordId, false);
    return { id: recordId, replayed: false };
  });
}

async function recordImportAudit(
  tx: Parameters<typeof audit.record>[0],
  workloadId: string,
  batchReference: string,
  row: NormalizedImportRow,
  recordId: string,
  replayed: boolean,
): Promise<void> {
  await audit.record(tx, {
    actorType: 'SYSTEM_WORKER',
    actorReference: workloadId,
    action: replayed ? 'FINANCE_RECONCILIATION_IMPORT_REPLAYED' : 'FINANCE_RECONCILIATION_IMPORTED',
    entityType: 'RECONCILIATION_RECORD',
    entityId: recordId,
    outcome: 'SUCCESS',
    requestId: randomUUID(),
    reason: 'Import normalized canonical statement row',
    metadata: {
      batchReference,
      rowReference: row.rowReference,
      sourceType: row.sourceType,
      payloadHash: row.importPayloadHash,
      replayed,
    },
  });
}

async function main(): Promise<void> {
  const filePath = process.argv[2];
  if (!filePath) throw new Error('Usage: finance:reconciliation:import <normalized-batch.json>');
  const workloadId = requireText(
    process.env.FINANCE_RECONCILIATION_IMPORT_WORKLOAD_ID,
    'workload identity',
    160,
  );
  const connectionString = process.env.FINANCE_RECONCILIATION_IMPORT_DATABASE_URL;
  if (!connectionString) throw new Error('FINANCE_RECONCILIATION_IMPORT_DATABASE_URL is required');

  const parsed: unknown = JSON.parse(await readFile(filePath, 'utf8'));
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid import batch document');
  const batch = parsed as Partial<ImportBatchInput>;
  const batchReference = requireText(batch.batchReference, 'batchReference', 180);
  if (!Array.isArray(batch.rows) || batch.rows.length < 1 || batch.rows.length > 1000) {
    throw new Error('Import batch must contain between 1 and 1000 rows');
  }

  const seenRows = new Set<string>();
  const rows = batch.rows.map((row) => {
    const normalized = normalizeRow(row, batchReference, workloadId);
    if (seenRows.has(normalized.rowReference))
      throw new Error('Duplicate rowReference in import batch');
    seenRows.add(normalized.rowReference);
    return normalized;
  });

  const db = createDatabaseClient(connectionString);
  const succeeded: ImportedResult[] = [];
  const failures: string[] = [];
  try {
    await db.$connect();
    const identity = await db.$queryRaw<
      Array<{ session_user: string }>
    >`SELECT session_user::text AS session_user`;
    if (identity[0]?.session_user !== 'finance_reconciliation_importer') {
      throw new Error('Import command must connect as finance_reconciliation_importer');
    }

    for (const row of rows) {
      try {
        succeeded.push(await importRow(db, workloadId, batchReference, row));
      } catch (error) {
        failures.push(
          `${row.rowReference}: ${error instanceof Error ? error.message : 'Unknown import failure'}`,
        );
      }
    }
  } finally {
    await db.$disconnect();
  }

  process.stdout.write(
    JSON.stringify({
      batchReference,
      workloadId,
      totalRows: rows.length,
      imported: succeeded.filter((result) => !result.replayed).length,
      replayed: succeeded.filter((result) => result.replayed).length,
      failed: failures.length,
      failures,
    }) + '\n',
  );
  if (failures.length > 0) process.exitCode = 1;
}

void main().catch((error) => {
  process.stderr.write(
    (error instanceof Error ? error.message : 'Unknown import command failure') + '\n',
  );
  process.exitCode = 1;
});
