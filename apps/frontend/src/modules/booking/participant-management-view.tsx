'use client';

import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';
import { formatIdr } from '@/lib/money';

type Participant = {
  participantId: string;
  participantReference: string;
  participantStatus: string;
  bookingReference: string;
  tripTitle: string;
  departureReference: string | null;
  departureStartsAt: string | null;
  assignmentStatus: string | null;
  participantName: string | null;
  phone: string | null;
  remainingAmount: string | null;
  paymentStatus: string;
  currency: string;
};
type ParticipantResponse = {
  data: Participant[];
  meta: {
    limit: number;
    offset: number;
    total: number;
    includesContactDetails: boolean;
    requestId: string;
  };
};

function date(value: string | null) {
  if (!value) return 'Belum ada Departure aktif';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(
        parsed,
      )
    : '—';
}
function money(value: string | null) {
  if (value === null) return '—';
  return formatIdr(value) ?? 'Nominal tidak valid';
}

export function ParticipantManagementView() {
  const session = useAuthSession();
  const canRead =
    (session.isOwner && session.mfaEnabled) || session.permissions.includes('participant.read');
  const [items, setItems] = useState<Participant[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedStatus, setAppliedStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [includesContactDetails, setIncludesContactDetails] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pageSize = 50;

  useEffect(() => {
    setLoading(true);
    setError('');
    setItems([]);
    if (!canRead) {
      setLoading(false);
      return;
    }
    let active = true;
    const params = new URLSearchParams({ limit: String(pageSize), offset: String(offset) });
    if (appliedQuery) params.set('q', appliedQuery);
    if (appliedStatus) params.set('status', appliedStatus);
    apiRequest<ParticipantResponse>('/admin/participants?' + params.toString())
      .then((result) => {
        if (!active) return;
        setItems(result.data);
        setTotal(result.meta.total);
        setIncludesContactDetails(result.meta.includesContactDetails);
        setError('');
      })
      .catch((cause) => {
        if (!active) return;
        setError(
          cause instanceof ApiError
            ? cause.status === 403
              ? 'Akun ini belum memiliki izin melihat data peserta.'
              : 'Data peserta gagal dimuat (' + cause.code + ').'
            : 'Terjadi kendala saat menghubungi backend.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canRead, appliedQuery, appliedStatus, offset]);

  if (!canRead) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-semibold text-slate-950">Participants</h1>
        <p className="mt-2 text-sm text-slate-600">
          Akun ini belum memiliki izin participant.read. Minta Owner memberikan akses sesuai tugas
          operasional.
        </p>
      </section>
    );
  }

  const applyFilters = () => {
    setOffset(0);
    setAppliedQuery(query.trim());
    setAppliedStatus(status);
  };

  return (
    <section className="space-y-5">
      <header>
        <p className="text-sm font-medium text-emerald-800">Operasional peserta</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Participants</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Cari peserta dari Booking yang sudah terkonfirmasi, lihat Departure terakhir, status
          peserta, dan sisa pembayaran. Data identitas lengkap tetap dilindungi oleh izin terpisah.
        </p>
      </header>
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
        <label className="grid gap-1 text-xs font-medium text-slate-700">
          Cari peserta / kode / Booking / Departure
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applyFilters();
            }}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            placeholder="Contoh: PAX-… atau NUN-…"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-slate-700">
          Status peserta
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            <option value="">Semua status</option>
            <option value="ACTIVE">Aktif</option>
            <option value="FORFEITED">FORFEITED</option>
            <option value="CANCELLED">Dibatalkan</option>
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="button"
            onClick={applyFilters}
            className="h-10 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Cari peserta
          </button>
        </div>
      </div>
      {includesContactDetails ? (
        <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-900">
          Nama dan nomor kontak ditampilkan karena akun memiliki izin khusus. Pembacaan kontak
          dicatat pada Audit Log. NIK, alamat lengkap, dan kontak darurat tidak ditampilkan di
          workspace ini.
        </p>
      ) : (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-700">
          Tampilan ini hanya memuat data operasional. Owner dapat memberikan izin
          participant.pii.read bila tugas Admin memerlukan nama dan nomor kontak peserta.
        </p>
      )}
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">Daftar peserta</h2>
        <span className="text-sm tabular-nums text-slate-600">
          {total.toLocaleString('id-ID')} peserta
        </span>
      </div>
      {loading ? (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"
        >
          Memuat data peserta…
        </div>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Tidak ada peserta yang cocok dengan pencarian ini.
        </div>
      ) : null}
      {!loading && items.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1000px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Peserta</th>
                <th className="px-4 py-3 font-semibold">Booking</th>
                <th className="px-4 py-3 font-semibold">Departure terakhir</th>
                <th className="px-4 py-3 font-semibold">Status peserta</th>
                <th className="px-4 py-3 font-semibold">Pembayaran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.participantId} className="align-top">
                  <td className="px-4 py-4">
                    <p className="font-medium text-slate-900">
                      {item.participantName ?? item.participantReference}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{item.participantReference}</p>
                    {item.phone ? (
                      <p className="mt-1 text-xs text-slate-600">{item.phone}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-medium text-slate-900">{item.bookingReference}</p>
                    <p className="mt-1 text-xs text-slate-600">{item.tripTitle}</p>
                  </td>
                  <td className="px-4 py-4 text-slate-700">
                    {item.departureReference ?? '—'}
                    <p className="mt-1 text-xs text-slate-500">{date(item.departureStartsAt)}</p>
                  </td>
                  <td className="px-4 py-4 text-slate-700">{item.participantStatus}</td>
                  <td className="px-4 py-4">
                    <p className="font-medium text-slate-900">
                      {item.paymentStatus === 'BALANCE_DUE'
                        ? 'Masih ada saldo'
                        : item.paymentStatus === 'PAID'
                          ? 'Lunas'
                          : 'Tidak dapat ditagih'}
                    </p>
                    <p className="mt-1 text-xs tabular-nums text-slate-600">
                      {money(item.remainingAmount)}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {!loading && total > 0 ? (
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset((value) => Math.max(0, value - pageSize))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <span className="text-xs text-slate-500">
            Menampilkan {offset + 1}–{Math.min(offset + items.length, total)} dari {total}
          </span>
          <button
            type="button"
            disabled={offset + pageSize >= total}
            onClick={() => setOffset((value) => value + pageSize)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      ) : null}
    </section>
  );
}
