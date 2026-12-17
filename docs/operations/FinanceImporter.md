# Finance Reconciliation Importer

## Tujuan

Perintah ini mengimpor baris statement yang sudah dinormalisasi ke dalam `ReconciliationRecord` tanpa endpoint Admin. Setiap baris tetap melewati pemeriksaan typed source, currency, statement-line uniqueness, source lock, dan cumulative source ceiling yang sama dengan rekonsiliasi Admin.

Format input perintah adalah JSON normalisasi internal. Parser file bank/provider belum diikat ke vendor karena provider statement belum dipilih.

## Batas kepercayaan

Importer wajib memakai login PostgreSQL khusus `finance_reconciliation_importer`. Database trigger memeriksa `session_user`, bukan hanya nilai workload ID yang dikirim aplikasi. Trigger juga mencocokkan workload, batch, row, dan payload hash dari transaction-local settings dengan kolom yang disimpan. Login aplikasi biasa tidak dapat menyamar sebagai importer hanya dengan mengisi setting tersebut.

Buat login ini secara terpisah pada setiap database deployment:

```sql
CREATE ROLE finance_reconciliation_importer LOGIN PASSWORD '<secret-dari-secret-manager>';
GRANT CONNECT ON DATABASE <nama_database> TO finance_reconciliation_importer;
GRANT USAGE ON SCHEMA public TO finance_reconciliation_importer;
GRANT SELECT, INSERT ON TABLE idempotency_records TO finance_reconciliation_importer;
GRANT SELECT, INSERT ON TABLE reconciliation_records TO finance_reconciliation_importer;
GRANT INSERT ON TABLE audit_events TO finance_reconciliation_importer;
```

Ketentuan:
- Jangan jadikan role ini anggota role aplikasi.
- Jangan berikan hak `UPDATE`, `DELETE`, `TRUNCATE`, `CREATE`, atau akses tulis ke tabel sumber canonical.
- Jangan gunakan `DATABASE_URL` aplikasi untuk proses import.
- Simpan kredensial pada secret manager deployment, bukan file repository.
- Workload ID harus stabil untuk identitas worker tersebut. Command importer memvalidasi panjang maksimal 160 karakter (`apps/api/src/commands/finance-reconciliation-import.ts`); kolom `created_by_workload_id` bertipe `VARCHAR(180)` pada migration M3C dan dipetakan Prisma sebagai `@db.VarChar(180)`. Batas input aplikasi dan panjang kolom adalah batas berbeda; nilai yang diterima aplikasi tetap muat pada kolom. Data Dictionary dan DDL Design harus mempertahankan kesesuaian dengan migration/schema contract.

Trigger `guard_reconciliation_record_insert` berjalan sebagai `SECURITY DEFINER` dengan `search_path` tetap agar dapat mengunci sumber canonical tanpa memberi importer hak update ke tabel sumber. Identitas login tetap diperiksa melalui `session_user`.

## Konfigurasi perintah

Set environment:
- `FINANCE_RECONCILIATION_IMPORT_DATABASE_URL`: connection string login khusus importer.
- `FINANCE_RECONCILIATION_IMPORT_WORKLOAD_ID`: identitas workload yang dicatat sebagai provenance.

Build API melalui Rush, lalu jalankan perintah dari project API:

```powershell
rush build --to @zirocraft/travel-api
rushx finance:reconciliation:import .\statement-batch.json
```

## Kontrak input

```json
{
  "batchReference": "bank-statement-2026-12-12-01",
  "rows": [
    {
      "rowReference": "line-000001",
      "sourceType": "PAYMENT_TRANSACTION",
      "sourceId": "00000000-0000-4000-8000-000000000001",
      "statementProvider": "BANK_X",
      "settlementAccountReference": "SETTLEMENT-ACCOUNT-01",
      "statementLineReference": "BANK-LINE-000001",
      "reconciledAmount": "100000.00",
      "currency": "IDR",
      "reconciledAt": "2026-12-12T10:00:00.000Z"
    }
  ]
}
```

`sourceType` menerima `PAYMENT_TRANSACTION`, `REFUND_PAYOUT`, `REFUND_PAYOUT_EXCEPTION`, atau `PAYMENT_EXCEPTION_RETURN`. Nilai `sourceId` harus UUID. Satu batch berisi 1–1000 baris dan `rowReference` harus unik dalam batch.

Validasi dan normalisasi mengikuti command pada `apps/api/src/commands/finance-reconciliation-import.ts`:

- `batchReference` wajib berupa teks nonkosong maksimal 180 karakter; `rowReference` maksimal 180 karakter dan unik dalam batch.
- `FINANCE_RECONCILIATION_IMPORT_WORKLOAD_ID` wajib nonkosong maksimal 160 karakter; koneksi harus menghasilkan `session_user = finance_reconciliation_importer`.
- `sourceId` wajib UUID; `sourceType` harus salah satu enum yang disebutkan di atas.
- `statementProvider` di-trim dan di-uppercase, maksimal 80 karakter, lalu harus cocok dengan `[A-Z0-9._-]{2,80}`.
- `settlementAccountReference` dan `statementLineReference` di-trim, masing-masing 2–180 karakter.
- `reconciledAmount` harus bernilai positif, maksimal 12 digit integer dan 2 digit pecahan; command mengkanonisasi nominal menjadi dua angka desimal sebelum menghitung payload hash.
- `currency` di-trim dan di-uppercase, lalu harus tepat tiga huruf kapital.
- `reconciledAt` harus dapat diparse sebagai timestamp valid dan tidak boleh berada di masa depan; nilai yang disimpan dinormalisasi ke ISO 8601 UTC.
- Duplikasi `rowReference` dalam satu batch ditolak sebelum koneksi database dibuka.
## Transaksi, idempotency, dan audit

- Setiap baris diproses dalam transaksi tersendiri; kegagalan satu baris tidak membatalkan baris lain yang sudah berhasil.
- Kunci idempotency dibentuk stabil dari workload ID, batch reference, dan row reference.
- Payload hash SHA-256 mencakup identitas batch/row/workload serta fakta statement yang dinormalisasi.
- Replay dengan hash sama mengembalikan record awal; key sama dengan payload berbeda ditolak.
- Baris baru disimpan sebagai `creation_channel=SYSTEM_IMPORT` dengan batch, row, payload hash, workload ID, dan idempotency record.
- Setiap import baru maupun replay menghasilkan AuditEvent bertipe `SYSTEM_WORKER`.
- Perintah mengeluarkan ringkasan jumlah imported/replayed/failed. Exit code `1` menandakan ada baris gagal; periksa `failures` pada output untuk retry terarah.
