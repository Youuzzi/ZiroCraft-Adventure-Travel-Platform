'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiCsvDownloadRequest, apiRequest } from '@/lib/api/client';
import { formatIdr } from '@/lib/money';
import { verifyStepUp } from '@/modules/identity/auth';
import { useAuthSession } from '@/features/identity/auth-gate';

const reports = [
  { key: 'booking-value', label: 'Nilai Booking' },
  { key: 'recognized-inflow', label: 'Inflow diakui' },
  { key: 'outstanding-obligation', label: 'Outstanding obligation' },
  { key: 'refund-outflow', label: 'Refund outflow' },
  { key: 'exceptional-refund-cash-out', label: 'Exceptional refund cash-out' },
  { key: 'payment-exception-return-cash-out', label: 'PaymentException return cash-out' },
  { key: 'recorded-expenses', label: 'Expense tercatat' },
  { key: 'finance-adjustments', label: 'Finance adjustments' },
  { key: 'payment-exception-queue', label: 'Antrean PaymentException' },
  { key: 'reconciliation-status', label: 'Status rekonsiliasi' },
] as const;

type ReportKey = (typeof reports)[number]['key'];
type ReportRow = {
  currency: string;
  amount?: string;
  recordCount?: number;
  bookingCount?: number;
  exceptionCount?: number;
  sourceCount?: number;
  bookingStatus?: string;
  status?: string;
  sourceType?: string;
  sourceAmount?: string;
  matchedAmount?: string;
};
type FinanceExportJob = {
  id: string;
  reportKey: ReportKey;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED';
  filters: { from?: string; to?: string };
  rowCount: number | null;
  dataAsOf: string | null;
  createdAt: string;
  completedAt: string | null;
  expiresAt: string | null;
  failureCode: string | null;
};
type FinanceReport = {
  reportKey: ReportKey;
  dataAsOf: string;
  dateFilters: { from: string | null; to: string | null };
  metricDateBase: string;
  rows: ReportRow[];
};

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function jakartaBoundary(date: string, end: boolean): string {
  return date + 'T' + (end ? '23:59:59.999' : '00:00:00.000') + '+07:00';
}

function formatMoney(amount: string): string {
  return formatIdr(amount) ?? 'Nominal tidak valid';
}

function rowLabel(row: ReportRow): string {
  if (row.bookingStatus) return row.bookingStatus;
  if (row.sourceType) return row.sourceType + ' · ' + (row.status ?? '—');
  return row.status ?? '—';
}

function rowCount(row: ReportRow): number | undefined {
  return row.bookingCount ?? row.recordCount ?? row.exceptionCount ?? row.sourceCount;
}

export function FinanceReportsView() {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canCreateExport = ownerBypass || session.permissions.includes('finance.report.export');
  const canDownloadExport = ownerBypass || session.permissions.includes('finance.report.download');
  const [mfaCode, setMfaCode] = useState('');
  const [exportReason, setExportReason] = useState('');
  const [downloadReason, setDownloadReason] = useState('');
  const [reportKey, setReportKey] = useState<ReportKey>('booking-value');
  const [from, setFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return localDateKey(date);
  });
  const [to, setTo] = useState(() => localDateKey(new Date()));
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportJob, setExportJob] = useState<FinanceExportJob | null>(null);
  const [exportError, setExportError] = useState('');
  const [creatingExport, setCreatingExport] = useState(false);
  const [downloadingExport, setDownloadingExport] = useState(false);

  const load = useCallback(async (key: ReportKey, fromDate: string, toDate: string) => {
    if (!fromDate || !toDate || fromDate > toDate) {
      setError('INVALID_FINANCE_DATE_RANGE');
      setReport(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({
        from: jakartaBoundary(fromDate, false),
        to: jakartaBoundary(toDate, true),
      });
      const result = await apiRequest<{ data: FinanceReport }>(
        '/admin/finance/reports/' + key + '?' + query.toString(),
      );
      setReport(result.data);
    } catch (cause: unknown) {
      setError(cause instanceof ApiError ? cause.code : 'FINANCE_REPORT_READ_FAILED');
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(reportKey, from, to);
  }, [load, reportKey, from, to]);

  useEffect(() => {
    if (!exportJob || (exportJob.status !== 'QUEUED' && exportJob.status !== 'RUNNING')) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void apiRequest<{ data: FinanceExportJob }>('/admin/finance/reports/exports/' + exportJob.id)
        .then((result) => {
          if (!cancelled) setExportJob(result.data);
        })
        .catch((cause: unknown) => {
          if (!cancelled)
            setExportError(
              cause instanceof ApiError ? cause.code : 'FINANCE_EXPORT_STATUS_READ_FAILED',
            );
        });
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [exportJob]);

  const requestExport = useCallback(async () => {
    if (!from || !to || from > to) return;
    setCreatingExport(true);
    setExportError('');
    try {
      if (exportReason.trim().length < 8 || exportReason.trim().length > 500 || !mfaCode.trim()) {
        setExportError('Alasan export dan kode authenticator wajib diisi.');
        return;
      }
      await verifyStepUp(mfaCode.trim());
      setMfaCode('');
      const result = await apiRequest<{ data: FinanceExportJob }>(
        '/admin/finance/reports/' + reportKey + '/exports',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': window.crypto.randomUUID() },
          body: JSON.stringify({
            from: jakartaBoundary(from, false),
            to: jakartaBoundary(to, true),
            reason: exportReason.trim(),
          }),
        },
      );
      setExportJob(result.data);
    } catch (cause: unknown) {
      setExportError(cause instanceof ApiError ? cause.code : 'FINANCE_EXPORT_REQUEST_FAILED');
    } finally {
      setCreatingExport(false);
    }
  }, [reportKey, from, to, exportReason, mfaCode]);

  const downloadExport = useCallback(async () => {
    if (!exportJob || exportJob.status !== 'SUCCEEDED') return;
    setDownloadingExport(true);
    setExportError('');
    try {
      if (
        downloadReason.trim().length < 8 ||
        downloadReason.trim().length > 500 ||
        !mfaCode.trim()
      ) {
        setExportError('Alasan unduh dan kode authenticator wajib diisi.');
        return;
      }
      await verifyStepUp(mfaCode.trim());
      setMfaCode('');
      const query = new URLSearchParams({ reason: downloadReason.trim() });
      const blob = await apiCsvDownloadRequest(
        '/admin/finance/reports/exports/' + exportJob.id + '/download?' + query.toString(),
      );
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'nun-finance-' + exportJob.reportKey + '-' + exportJob.id + '.csv';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (cause: unknown) {
      setExportError(cause instanceof ApiError ? cause.code : 'FINANCE_EXPORT_DOWNLOAD_FAILED');
    } finally {
      setDownloadingExport(false);
    }
  }, [exportJob, downloadReason, mfaCode]);

  return (
    <section className="space-y-5">
      <header className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Laporan · FINANCE</p>
        <h2 className="mt-2 font-editorial text-3xl text-ink">Laporan keuangan operasional</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Laporan mengikuti metrik dan tanggal sumber yang sama dengan ringkasan Finance. Seluruh
          nominal menggunakan IDR (Rupiah Indonesia); laporan ini bukan buku besar atau laporan
          laba-rugi.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3 border border-slate-300 bg-white p-4">
        <label className="grid gap-1 text-xs text-ink-secondary">
          Jenis laporan
          <select
            value={reportKey}
            onChange={(event) => setReportKey(event.target.value as ReportKey)}
            className="min-w-64 border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
          >
            {reports.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-ink-secondary">
          Dari tanggal
          <input
            type="date"
            required
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="border border-slate-300 px-3 py-2 text-sm text-ink"
          />
        </label>
        <label className="grid gap-1 text-xs text-ink-secondary">
          Sampai tanggal
          <input
            type="date"
            required
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="border border-slate-300 px-3 py-2 text-sm text-ink"
          />
        </label>
        {report ? (
          <p className="text-xs text-ink-muted">
            Snapshot:{' '}
            {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(
              new Date(report.dataAsOf),
            )}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 border border-slate-300 bg-white p-4">
        {canCreateExport || canDownloadExport ? (
          <label className="grid w-full gap-1 text-xs text-ink-secondary sm:max-w-sm">
            Kode authenticator untuk export atau unduh
            <input
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              className="min-h-10 border border-slate-300 px-3 text-sm text-ink"
            />
          </label>
        ) : null}
        {canCreateExport ? (
          <div className="grid w-full gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs text-ink-secondary">
              Alasan export (8–500 karakter)
              <input
                value={exportReason}
                onChange={(event) => setExportReason(event.target.value)}
                maxLength={500}
                className="min-h-10 border border-slate-300 px-3 text-sm text-ink"
              />
            </label>
            <button
              type="button"
              disabled={
                !report ||
                loading ||
                creatingExport ||
                exportReason.trim().length < 8 ||
                !mfaCode.trim()
              }
              onClick={() => void requestExport()}
              className="bg-forest px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creatingExport ? 'Membuat permintaan…' : 'Buat file CSV'}
            </button>
          </div>
        ) : null}
        {exportJob ? (
          <div className="min-w-0 text-sm text-ink-secondary">
            <p>
              Status export:{' '}
              <span className="font-semibold text-ink">
                {
                  {
                    QUEUED: 'Dalam antrean',
                    RUNNING: 'Sedang dibuat',
                    SUCCEEDED: 'Siap diunduh',
                    FAILED: 'Gagal',
                    EXPIRED: 'Kedaluwarsa',
                  }[exportJob.status]
                }
              </span>
            </p>
            <p className="text-xs">
              Berlaku 24 jam setelah selesai. Job: {exportJob.id.slice(0, 8)}
            </p>
          </div>
        ) : (
          <p className="text-xs text-ink-muted">
            File CSV privat, tersedia 24 jam setelah selesai.
          </p>
        )}
        {exportJob?.status === 'SUCCEEDED' && canDownloadExport ? (
          <div className="grid w-full gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs text-ink-secondary">
              Alasan unduh (8–500 karakter)
              <input
                value={downloadReason}
                onChange={(event) => setDownloadReason(event.target.value)}
                maxLength={500}
                className="min-h-10 border border-slate-300 px-3 text-sm text-ink"
              />
            </label>
            <button
              type="button"
              disabled={downloadingExport || downloadReason.trim().length < 8 || !mfaCode.trim()}
              onClick={() => void downloadExport()}
              className="border border-forest px-4 py-2 text-sm font-semibold text-forest disabled:opacity-50"
            >
              {downloadingExport ? 'Mengunduh…' : 'Unduh CSV'}
            </button>
          </div>
        ) : null}
        {exportError ? (
          <p role="alert" className="w-full text-xs text-red-800">
            Export: {exportError}
          </p>
        ) : null}
      </div>

      {report ? (
        <div className="border border-slate-300 bg-white p-4">
          <p className="text-xs text-ink-secondary">
            Basis tanggal: <span className="font-medium text-ink">{report.metricDateBase}</span>
          </p>
        </div>
      ) : null}

      {loading ? (
        <p role="status" className="py-8 text-sm text-ink-secondary">
          Memuat laporan Finance…
        </p>
      ) : error ? (
        <p role="alert" className="border-y border-red-300 py-5 text-sm text-red-800">
          Laporan tidak dapat dimuat ({error}). Periksa sesi dan permission Finance.
        </p>
      ) : report && report.rows.length === 0 ? (
        <p className="border-y border-slate-300 py-8 text-sm text-ink-secondary">
          Tidak ada data pada rentang tanggal dan laporan ini.
        </p>
      ) : report ? (
        <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead className="bg-surface text-xs text-ink-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Kelompok</th>
                <th className="px-4 py-3 font-medium">Jumlah catatan</th>
                <th className="px-4 py-3 text-right font-medium">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {report.rows.map((row, index) => {
                const amount = row.amount ?? row.matchedAmount ?? '0';
                const count = rowCount(row);
                return (
                  <tr key={row.currency + '-' + rowLabel(row) + '-' + index}>
                    <td className="px-4 py-3 text-sm font-medium text-ink">
                      {rowLabel(row)}
                      {row.sourceAmount ? (
                        <span className="mt-1 block text-xs font-normal text-ink-muted">
                          Nilai sumber {formatMoney(row.sourceAmount)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-sm tabular-nums text-ink-secondary">
                      {count === undefined ? '—' : count.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-medium tabular-nums text-ink">
                      {formatMoney(amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
