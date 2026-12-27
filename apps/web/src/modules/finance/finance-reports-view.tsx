'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';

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

type ReportKey = typeof reports[number]['key'];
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
type FinanceReport = {
  reportKey: ReportKey;
  dataAsOf: string;
  dateFilters: { from: string | null; to: string | null };
  metricDateBase: string;
  currencyPolicy: string;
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

function formatMoney(amount: string, currency: string): string {
  const match = /^(-?)([0-9]+)(?:\.([0-9]{1,2}))?$/.exec(amount);
  if (!match) return currency + ' ' + amount;
  const whole = BigInt(match[2]!).toLocaleString('id-ID');
  const fraction = (match[3] ?? '').padEnd(2, '0');
  return currency + ' ' + match[1] + whole + ',' + fraction;
}

function rowLabel(row: ReportRow): string {
  if (row.bookingStatus) return row.bookingStatus;
  if (row.sourceType) return row.sourceType + ' · ' + (row.status ?? '—');
  return row.status ?? row.currency;
}

function rowCount(row: ReportRow): number | undefined {
  return row.bookingCount ?? row.recordCount ?? row.exceptionCount ?? row.sourceCount;
}

export function FinanceReportsView() {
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

  return (
    <section className="space-y-5">
      <header className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Laporan · FINANCE</p>
        <h2 className="mt-2 font-editorial text-3xl text-ink">Laporan keuangan operasional</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Laporan mengikuti metrik dan tanggal sumber yang sama dengan ringkasan Finance. Seluruh nominal menggunakan IDR (Rupiah Indonesia); laporan ini bukan buku besar atau laporan laba-rugi.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3 border border-slate-300 bg-white p-4">
        <label className="grid gap-1 text-xs text-ink-secondary">
          Jenis laporan
          <select value={reportKey} onChange={event => setReportKey(event.target.value as ReportKey)} className="min-w-64 border border-slate-300 bg-white px-3 py-2 text-sm text-ink">
            {reports.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-ink-secondary">
          Dari tanggal
          <input type="date" required value={from} onChange={event => setFrom(event.target.value)} className="border border-slate-300 px-3 py-2 text-sm text-ink" />
        </label>
        <label className="grid gap-1 text-xs text-ink-secondary">
          Sampai tanggal
          <input type="date" required value={to} onChange={event => setTo(event.target.value)} className="border border-slate-300 px-3 py-2 text-sm text-ink" />
        </label>
        {report ? <p className="text-xs text-ink-muted">Snapshot: {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(report.dataAsOf))}</p> : null}
      </div>

      {report ? (
        <div className="border border-slate-300 bg-white p-4">
          <p className="text-xs text-ink-secondary">Basis tanggal: <span className="font-medium text-ink">{report.metricDateBase}</span></p>
          <p className="mt-1 text-xs text-ink-muted">{report.currencyPolicy}</p>
        </div>
      ) : null}

      {loading ? <p role="status" className="py-8 text-sm text-ink-secondary">Memuat laporan Finance…</p>
        : error ? <p role="alert" className="border-y border-red-300 py-5 text-sm text-red-800">Laporan tidak dapat dimuat ({error}). Periksa sesi dan permission Finance.</p>
        : report && report.rows.length === 0 ? <p className="border-y border-slate-300 py-8 text-sm text-ink-secondary">Tidak ada data pada rentang tanggal dan laporan ini.</p>
        : report ? (
          <div className="overflow-x-auto border border-slate-300 bg-white">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead className="bg-surface text-xs text-ink-secondary"><tr>
                <th className="px-4 py-3 font-medium">Kelompok</th>
                <th className="px-4 py-3 font-medium">Mata uang</th>
                <th className="px-4 py-3 font-medium">Jumlah catatan</th>
                <th className="px-4 py-3 text-right font-medium">Nominal</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-200">
                {report.rows.map((row, index) => {
                  const amount = row.amount ?? row.matchedAmount ?? '0.00';
                  const count = rowCount(row);
                  return <tr key={row.currency + '-' + rowLabel(row) + '-' + index}>
                    <td className="px-4 py-3 text-sm font-medium text-ink">
                      {rowLabel(row)}
                      {row.sourceAmount ? <span className="mt-1 block text-xs font-normal text-ink-muted">Nilai sumber {formatMoney(row.sourceAmount, row.currency)}</span> : null}
                    </td>
                    <td className="px-4 py-3 text-sm text-ink-secondary">{row.currency}</td>
                    <td className="px-4 py-3 text-sm tabular-nums text-ink-secondary">{count === undefined ? '—' : count.toLocaleString('id-ID')}</td>
                    <td className="px-4 py-3 text-right text-sm font-medium tabular-nums text-ink">{formatMoney(amount, row.currency)}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : null}
    </section>
  );
}
