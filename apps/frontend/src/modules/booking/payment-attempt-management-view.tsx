'use client';

import { formatIdr } from '@/lib/money';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';

type Attempt = {
  id: string;
  bookingReference: string;
  tripTitle: string;
  departureReference: string;
  paymentStage: string;
  amount: string;
  currency: string;
  status: string;
  providerStatus: string | null;
  providerOrderReference: string;
  createdAt: string;
  providerExpiresAt: string | null;
};
type AttemptResponse = { data: Attempt[]; meta: { limit: number; offset: number; total: number } };
const PAGE_SIZE = 25;
function money(value: string) {
  return formatIdr(value) ?? 'Nominal tidak valid';
}
function date(value: string | null) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
    : '—';
}
function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Akun ini belum memiliki izin rekonsiliasi pembayaran.';
    return 'Data pembayaran gagal dimuat (' + error.code + ').';
  }
  return 'Terjadi kendala saat menghubungi backend.';
}
const reconcilable = new Set(['CREATING', 'PENDING', 'UNKNOWN', 'EXCEPTION']);
const statusGroups = [
  {
    key: 'settled',
    title: 'Pembayaran berhasil',
    description: 'Transaksi yang sudah diverifikasi dan diakui backend.',
    statuses: ['SETTLED'],
  },
  {
    key: 'in-progress',
    title: 'Dalam proses / perlu pemeriksaan',
    description:
      'Transaksi yang masih dibuat, menunggu, atau membutuhkan sinkronisasi status provider.',
    statuses: ['CREATING', 'PENDING', 'UNKNOWN'],
  },
  {
    key: 'unsuccessful',
    title: 'Tidak berhasil',
    description: 'Transaksi gagal, kedaluwarsa, dibatalkan, atau ditolak provider.',
    statuses: ['FAILED', 'EXPIRED', 'CANCELLED', 'DENIED'],
  },
  {
    key: 'exceptions',
    title: 'Pengecualian pembayaran',
    description:
      'Pembayaran terlambat atau kondisi yang membutuhkan pemeriksaan khusus; tidak otomatis mengonfirmasi Booking.',
    statuses: ['EXCEPTION', 'LATE_SUCCESS'],
  },
] as const;
function statusTone(status: string) {
  if (status === 'SETTLED')
    return 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800';
  if (['CREATING', 'PENDING', 'UNKNOWN'].includes(status))
    return 'inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800';
  if (['FAILED', 'EXPIRED', 'CANCELLED', 'DENIED'].includes(status))
    return 'inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700';
  return 'inline-flex rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800';
}

export function PaymentAttemptManagementView() {
  const session = useAuthSession();
  const canReconcile =
    (session.isOwner && session.mfaEnabled) ||
    session.permissions.includes('payment.attempt.reconcile');
  const [items, setItems] = useState<Attempt[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load(nextOffset: number, search: string, status: string) {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(nextOffset) });
      if (search.trim()) params.set('q', search.trim());
      if (status) params.set('status', status);
      const result = await apiRequest<AttemptResponse>(
        '/admin/payments/attempts?' + params.toString(),
      );
      setItems(result.data);
      setTotal(result.meta.total);
      setOffset(result.meta.offset);
    } catch (cause) {
      setError(errorText(cause));
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canReconcile) void load(0, '', '');
    else setLoading(false);
  }, [canReconcile]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedQuery(query.trim());
    void load(0, query.trim(), statusFilter);
  }

  async function reconcile(event: FormEvent<HTMLFormElement>, attemptId: string) {
    event.preventDefault();
    const reason = reasons[attemptId]?.trim() ?? '';
    if (reason.length < 8 || reason.length > 500) {
      setError('Alasan rekonsiliasi harus 8–500 karakter.');
      return;
    }
    setBusyId(attemptId);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest<{ data: { outcome?: string; status?: string } }>(
        '/admin/payments/attempts/' + attemptId + '/reconcile',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ reason }),
        },
      );
      setNotice(
        'Rekonsiliasi selesai: ' +
          (result.data.outcome ?? result.data.status ?? 'hasil diperbarui') +
          '.',
      );
      setReasons((current) => ({ ...current, [attemptId]: '' }));
      await load(offset, appliedQuery, statusFilter);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusyId(null);
    }
  }

  const groups = statusGroups.map((group) => ({
    ...group,
    items: items.filter((item) => (group.statuses as readonly string[]).includes(item.status)),
  }));

  if (!canReconcile)
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-slate-950">Pembayaran</h1>
        <p className="mt-2 text-sm text-slate-600">
          Akun ini belum memiliki izin payment.attempt.reconcile.
        </p>
      </section>
    );

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Pembayaran</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau PaymentAttempt dan rekonsiliasi status langsung ke Midtrans. Status provider
            tetap menjadi sumber kebenaran.
          </p>
        </div>
        <span className="text-sm text-slate-600">{total.toLocaleString('id-ID')} attempt</span>
      </header>
      <form onSubmit={search} className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="payment-attempt-search">
          Cari Booking atau referensi provider
        </label>
        <input
          id="payment-attempt-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari Booking atau referensi provider"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
        />
        <label className="sr-only" htmlFor="payment-attempt-status">
          Filter status
        </label>
        <select
          id="payment-attempt-status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="">Semua status</option>
          {[
            'CREATING',
            'PENDING',
            'UNKNOWN',
            'SETTLED',
            'EXPIRED',
            'CANCELLED',
            'DENIED',
            'FAILED',
            'EXCEPTION',
            'LATE_SUCCESS',
          ].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Terapkan
        </button>
      </form>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {notice}
        </p>
      ) : null}
      <div className="space-y-4">
        {loading ? (
          <div
            role="status"
            className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"
          >
            Memuat PaymentAttempt…
          </div>
        ) : null}
        {!loading && items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {error ? 'Data belum dapat ditampilkan.' : 'Belum ada PaymentAttempt pada filter ini.'}
          </div>
        ) : null}
        {!loading
          ? groups.map((group) => (
              <section
                key={group.key}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{group.title}</h2>
                    <p className="mt-1 text-xs text-slate-600">{group.description}</p>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600">
                    {group.items.length} transaksi di halaman ini
                  </span>
                </header>
                {group.items.length === 0 ? (
                  <p className="px-4 py-5 text-sm text-slate-500">
                    Tidak ada transaksi pada kelompok ini di halaman/filter saat ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
                      <thead className="bg-white text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Booking / Trip</th>
                          <th className="px-4 py-3 font-semibold">Tahap</th>
                          <th className="px-4 py-3 text-right font-semibold">Nominal</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 font-semibold">Dibuat</th>
                          <th className="px-4 py-3 font-semibold">Rekonsiliasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.items.map((item) => (
                          <tr key={item.id} className="align-top">
                            <td className="px-4 py-4">
                              <div className="font-semibold text-slate-900">
                                {item.bookingReference}
                              </div>
                              <div className="mt-1 text-xs text-slate-600">
                                {item.tripTitle} · {item.departureReference}
                              </div>
                              <div className="mt-1 text-[11px] text-slate-500">
                                {item.providerOrderReference}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <span className="font-medium text-slate-900">
                                {item.paymentStage}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right tabular-nums text-slate-800">
                              {money(item.amount)}
                            </td>
                            <td className="px-4 py-4">
                              <span className={statusTone(item.status)}>{item.status}</span>
                              <div className="mt-1 text-xs text-slate-500">
                                {item.providerStatus ?? 'Belum ada status provider'}
                              </div>
                              <div className="mt-1 text-xs text-slate-500">
                                Berlaku sampai {date(item.providerExpiresAt)}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-xs text-slate-600">
                              {date(item.createdAt)}
                            </td>
                            <td className="px-4 py-4">
                              {reconcilable.has(item.status) ? (
                                <form
                                  onSubmit={(event) => void reconcile(event, item.id)}
                                  className="min-w-[230px] space-y-2"
                                >
                                  <label className="sr-only" htmlFor={'reason-' + item.id}>
                                    Alasan rekonsiliasi
                                  </label>
                                  <input
                                    id={'reason-' + item.id}
                                    value={reasons[item.id] ?? ''}
                                    onChange={(event) =>
                                      setReasons((current) => ({
                                        ...current,
                                        [item.id]: event.target.value,
                                      }))
                                    }
                                    minLength={8}
                                    maxLength={500}
                                    placeholder="Alasan rekonsiliasi (min. 8 karakter)"
                                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                                  />
                                  <button
                                    type="submit"
                                    disabled={
                                      busyId !== null || (reasons[item.id]?.trim().length ?? 0) < 8
                                    }
                                    className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                                  >
                                    {busyId === item.id ? 'Memeriksa…' : 'Cek status Midtrans'}
                                  </button>
                                </form>
                              ) : (
                                <span className="text-xs text-slate-500">Status terminal</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))
          : null}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-sm text-slate-600">
        <span>
          Menampilkan {total === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE_SIZE, total)} dari{' '}
          {total} attempt
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load(Math.max(0, offset - PAGE_SIZE), appliedQuery, statusFilter)}
            disabled={loading || offset === 0}
            className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <button
            type="button"
            onClick={() => void load(offset + PAGE_SIZE, appliedQuery, statusFilter)}
            disabled={loading || offset + PAGE_SIZE >= total}
            className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      </footer>
    </section>
  );
}
