'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { formatIdr } from '@/lib/money';

type MoneyMetric = { currency: string; amount: string; recordCount: number };
type BookingMetric = {
  currency: string;
  bookingStatus: string;
  amount: string;
  bookingCount: number;
};
type QueueMetric = { currency: string; status: string; amount: string; exceptionCount: number };
type ReconciliationMetric = {
  currency: string;
  sourceType: string;
  status: string;
  sourceAmount: string;
  matchedAmount: string;
  sourceCount: number;
};
type FinanceOverview = {
  dataAsOf: string;
  dateFilters: { from: string | null; to: string | null };
  metricDateBases: Record<string, string>;
  currencyPolicy: string;
  metrics: {
    bookingValue: BookingMetric[];
    recognizedInflow: MoneyMetric[];
    outstandingObligation: Array<MoneyMetric & { bookingCount: number }>;
    refundOutflow: MoneyMetric[];
    exceptionalRefundCashOut: MoneyMetric[];
    paymentExceptionReturnCashOut: MoneyMetric[];
    recordedExpenses: MoneyMetric[];
    financeAdjustments: MoneyMetric[];
    paymentExceptionQueue: QueueMetric[];
    reconciliationStatus: ReconciliationMetric[];
  };
};

type DisplayRow = { currency: string; amount: string; label?: string; count?: number };
function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function jakartaBoundary(date: string, end: boolean): string {
  return `${date}T${end ? '23:59:59.999' : '00:00:00.000'}+07:00`;
}
function formatMoney(amount: string): string {
  return formatIdr(amount) ?? 'Nominal tidak valid';
}
function MetricCard({
  title,
  note,
  rows,
  empty = 'Tidak ada data pada rentang ini.',
}: {
  title: string;
  note: string;
  rows: DisplayRow[];
  empty?: string;
}) {
  return (
    <section className="border border-slate-300 bg-white p-5">
      <h3 className="font-editorial text-xl text-ink">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-ink-secondary">{note}</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-ink-muted">{empty}</p>
      ) : (
        <div className="mt-4 divide-y divide-slate-200">
          {rows.map((row, index) => (
            <div
              key={`${row.currency}-${row.label ?? 'total'}-${index}`}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="text-sm font-medium text-ink">{row.label ?? 'IDR'}</p>
                {row.count !== undefined ? (
                  <p className="text-xs text-ink-muted">
                    {row.count.toLocaleString('id-ID')} catatan
                  </p>
                ) : null}
              </div>
              <p className="text-sm font-semibold tabular-nums text-ink">
                {formatMoney(row.amount)}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function FinanceOverviewView() {
  const [from, setFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return localDateKey(date);
  });
  const [to, setTo] = useState(() => localDateKey(new Date()));
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (fromDate: string, toDate: string) => {
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({
        from: jakartaBoundary(fromDate, false),
        to: jakartaBoundary(toDate, true),
      });
      const result = await apiRequest<{ data: FinanceOverview }>(
        `/admin/finance/overview?${query.toString()}`,
      );
      setOverview(result.data);
    } catch (cause: unknown) {
      setError(cause instanceof ApiError ? cause.code : 'FINANCE_OVERVIEW_READ_FAILED');
      setOverview(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(from, to);
  }, []);

  const metrics = overview?.metrics;
  const bookingRows: DisplayRow[] =
    metrics?.bookingValue.map((row) => ({
      currency: row.currency,
      amount: row.amount,
      label: row.bookingStatus,
      count: row.bookingCount,
    })) ?? [];
  const queueRows: DisplayRow[] =
    metrics?.paymentExceptionQueue.map((row) => ({
      currency: row.currency,
      amount: row.amount,
      label: row.status,
      count: row.exceptionCount,
    })) ?? [];
  const reconciliationRows: DisplayRow[] =
    metrics?.reconciliationStatus.map((row) => ({
      currency: row.currency,
      amount: row.matchedAmount,
      label: `${row.sourceType} · ${row.status} (sumber ${formatMoney(row.sourceAmount)})`,
      count: row.sourceCount,
    })) ?? [];

  return (
    <section className="space-y-5">
      <header className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Ringkasan · FINANCE</p>
        <h2 className="mt-2 font-editorial text-3xl text-ink">Ringkasan keuangan</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Setiap angka adalah metrik terpisah berdasarkan sumber dan tanggalnya. Seluruh nominal
          menggunakan IDR (Rupiah Indonesia). Ini bukan laporan laba-rugi atau buku besar akuntansi.
        </p>
      </header>

      <form
        className="flex flex-wrap items-end gap-3 border border-slate-300 bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (from && to && from > to) {
            setError('INVALID_FINANCE_DATE_RANGE');
            return;
          }
          void load(from, to);
        }}
      >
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
        <button
          type="submit"
          disabled={loading}
          className="bg-forest px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? 'Memuat…' : 'Terapkan rentang'}
        </button>
        {overview ? (
          <p className="text-xs text-ink-muted">
            Snapshot data:{' '}
            {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(
              new Date(overview.dataAsOf),
            )}
          </p>
        ) : null}
      </form>

      {loading ? (
        <p role="status" className="py-8 text-sm text-ink-secondary">
          Memuat ringkasan Finance…
        </p>
      ) : error ? (
        <p role="alert" className="border-y border-red-300 py-5 text-sm text-red-800">
          Ringkasan tidak dapat dimuat ({error}). Periksa sesi dan permission Finance.
        </p>
      ) : metrics ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <MetricCard
              title="Nilai Booking"
              note="Nilai komersial snapshot Booking, dipisahkan menurut status; bukan kas diterima."
              rows={bookingRows}
            />
            <MetricCard
              title="Inflow diakui"
              note="PaymentTransaction tervalidasi berdasarkan waktu diterima."
              rows={metrics.recognizedInflow.map((row) => ({ ...row, count: row.recordCount }))}
            />
            <MetricCard
              title="Outstanding obligation"
              note="Sisa alokasi hanya peserta ACTIVE; peserta FORFEITED/CANCELLED tidak membebani peserta aktif."
              rows={metrics.outstandingObligation.map((row) => ({
                currency: row.currency,
                amount: row.amount,
                count: row.bookingCount,
              }))}
            />
            <MetricCard
              title="Refund outflow"
              note="Hanya payout Refund sukses berdasarkan paid_at."
              rows={metrics.refundOutflow.map((row) => ({ ...row, count: row.recordCount }))}
            />
            <MetricCard
              title="Exceptional refund cash-out"
              note="Transfer tambahan yang sudah VERIFIED; terpisah dari refund normal."
              rows={metrics.exceptionalRefundCashOut.map((row) => ({
                ...row,
                count: row.recordCount,
              }))}
            />
            <MetricCard
              title="PaymentException return cash-out"
              note="Hanya RETURN_FUNDS final dengan payout attempt sukses dan bukti/reference."
              rows={metrics.paymentExceptionReturnCashOut.map((row) => ({
                ...row,
                count: row.recordCount,
              }))}
            />
            <MetricCard
              title="Expense tercatat"
              note="Hanya Expense berstatus RECORDED; VOIDED dikecualikan."
              rows={metrics.recordedExpenses.map((row) => ({ ...row, count: row.recordCount }))}
            />
            <MetricCard
              title="Finance adjustments"
              note="Penyesuaian bertanda untuk pelaporan saja; bukan transaksi kas."
              rows={metrics.financeAdjustments.map((row) => ({ ...row, count: row.recordCount }))}
            />
            <MetricCard
              title="Antrean PaymentException"
              note="Jumlah dan nominal receipt per status terkini; bukan tambahan inflow."
              rows={queueRows}
            />
            <MetricCard
              title="Status rekonsiliasi"
              note="Sumber dan nilai matched ditampilkan sebagai kontrol; tidak ditambahkan ke kas."
              rows={reconciliationRows}
            />
          </div>
          <p className="text-xs leading-5 text-ink-muted">
            Basis tanggal tiap metrik mengikuti sumbernya. Rekonsiliasi hanya menilai sumber yang
            memiliki ReconciliationRecord dalam rentang tanggal yang dipilih.
          </p>
        </>
      ) : null}
    </section>
  );
}
