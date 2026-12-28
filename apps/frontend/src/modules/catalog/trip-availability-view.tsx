'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/features/identity/auth';
import { useAuthSession } from '@/features/identity/auth-gate';

type TripAvailability = {
  id: string;
  slug: string;
  title: string;
  participationType: string;
  publicationStatus: string;
  availabilityStatus: 'ON' | 'OFF';
  availabilityReason: string | null;
  availabilityChangedAt: string | null;
  availabilityChangedByName: string | null;
};
type PendingChange = { productId: string; status: 'ON' | 'OFF'; title: string };

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Jakarta',
      }).format(new Date(value))
    : 'Belum pernah diubah';

export function TripAvailabilityView() {
  const session = useAuthSession();
  const canManage = session.permissions.includes('catalog.product.availability.manage');
  const canEdit = session.permissions.includes('catalog.product.update');
  const [items, setItems] = useState<TripAvailability[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'ON' | 'OFF'>('ALL');
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [reason, setReason] = useState('');
  const [stepUpCode, setStepUpCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ data: TripAvailability[] }>('/admin/catalog/travel-products/availability')
      .then((result) => {
        if (active) setItems(result.data);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof ApiError ? cause.code : 'TRIP_AVAILABILITY_READ_FAILED');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  async function confirmChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(stepUpCode.trim());
      await apiRequest('/admin/catalog/travel-products/' + pending.productId + '/availability', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ status: pending.status, reason: reason.trim() }),
      });
      setNotice(pending.title + ' berhasil diubah menjadi ' + pending.status + '.');
      setPending(null);
      setReason('');
      setStepUpCode('');
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'TRIP_AVAILABILITY_UPDATE_FAILED');
    } finally {
      setSaving(false);
    }
  }

  const visible = items.filter((item) => filter === 'ALL' || item.availabilityStatus === filter);
  const onCount = items.filter((item) => item.availabilityStatus === 'ON').length;
  const offCount = items.length - onCount;

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">CMS · Operasional Trip</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Trip Availability</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Atur apakah Trip boleh ditampilkan kepada publik. Status ini hanya untuk CMS dan tidak
          pernah ditampilkan kepada peserta.
        </p>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="border-y border-slate-200 py-3">
          <p className="text-2xl font-semibold text-ink">{items.length}</p>
          <p className="text-xs text-ink-muted">Total Trip</p>
        </div>
        <div className="border-y border-slate-200 py-3">
          <p className="text-2xl font-semibold text-forest">{onCount}</p>
          <p className="text-xs text-ink-muted">ON</p>
        </div>
        <div className="border-y border-slate-200 py-3">
          <p className="text-2xl font-semibold text-red-700">{offCount}</p>
          <p className="text-xs text-ink-muted">OFF</p>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          Permintaan gagal ({error}).
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="border-l-2 border-forest bg-forest/5 px-4 py-3 text-sm text-forest"
        >
          {notice}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(['ALL', 'ON', 'OFF'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={
                'min-h-9 border px-3 text-xs font-semibold ' +
                (filter === value
                  ? 'border-forest bg-forest/5 text-forest'
                  : 'border-slate-300 text-ink-secondary')
              }
            >
              {value === 'ALL' ? 'Semua' : value}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setRefresh((value) => value + 1)}
          disabled={loading}
          className="min-h-9 border border-slate-300 px-3 text-xs text-ink"
        >
          Muat ulang
        </button>
      </div>

      {loading ? (
        <p role="status" className="py-8 text-sm text-ink-secondary">
          Memuat daftar Trip…
        </p>
      ) : null}
      {!loading && visible.length === 0 ? (
        <p className="border-y border-slate-200 py-8 text-sm text-ink-secondary">
          Tidak ada Trip untuk filter ini.
        </p>
      ) : null}
      {!loading && visible.length > 0 ? (
        <div className="overflow-x-auto border-y border-slate-200">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-ink-secondary">
              <tr>
                <th className="px-3 py-3 font-medium">Trip</th>
                <th className="px-3 py-3 font-medium">Publikasi</th>
                <th className="px-3 py-3 font-medium">Availability</th>
                <th className="px-3 py-3 font-medium">Alasan terakhir</th>
                <th className="px-3 py-3 font-medium">Diubah oleh / waktu</th>
                <th className="px-3 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visible.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-3">
                    <p className="font-semibold text-ink">{item.title}</p>
                    <p className="mt-1 text-xs text-ink-muted">{item.slug}</p>
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-secondary">{item.publicationStatus}</td>
                  <td className="px-3 py-3">
                    <span
                      className={
                        'text-xs font-semibold ' +
                        (item.availabilityStatus === 'ON' ? 'text-forest' : 'text-red-700')
                      }
                    >
                      {item.availabilityStatus}
                    </span>
                  </td>
                  <td className="max-w-56 px-3 py-3 text-xs text-ink-secondary">
                    {item.availabilityReason ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-secondary">
                    {item.availabilityChangedByName ?? '—'}
                    <span className="mt-1 block">{formatDate(item.availabilityChangedAt)}</span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      {canEdit ? (
                        <a
                          className="text-xs font-semibold text-forest underline underline-offset-2"
                          href={'/dashboard/trips?productId=' + item.id}
                        >
                          Edit
                        </a>
                      ) : null}
                      {canManage ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPending({
                              productId: item.id,
                              status: item.availabilityStatus === 'ON' ? 'OFF' : 'ON',
                              title: item.title,
                            })
                          }
                          className="text-xs font-semibold text-ink underline underline-offset-2"
                        >
                          {item.availabilityStatus === 'ON' ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {pending ? (
        <form
          onSubmit={confirmChange}
          className="space-y-3 border border-slate-300 bg-white p-4 sm:p-5"
        >
          <h2 className="font-semibold text-ink">
            {pending.status === 'OFF' ? 'Nonaktifkan Trip' : 'Aktifkan kembali Trip'}
          </h2>
          <p className="text-sm text-ink-secondary">
            {pending.title} akan berstatus {pending.status}.{' '}
            {pending.status === 'OFF'
              ? 'Trip langsung disembunyikan dari website publik dan tidak menerima Booking baru.'
              : 'Trip kembali terlihat menggunakan published revision terakhir.'}
          </p>
          <label className="block text-xs font-medium text-ink-secondary">
            Alasan (wajib, 8–240 karakter)
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={8}
              maxLength={240}
              required
              rows={2}
              className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="block text-xs font-medium text-ink-secondary">
            Kode MFA
            <input
              value={stepUpCode}
              onChange={(event) => setStepUpCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving || reason.trim().length < 8 || !stepUpCode.trim()}
              className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? 'Menyimpan…' : 'Konfirmasi ' + pending.status}
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              disabled={saving}
              className="min-h-10 border border-slate-300 px-4 text-sm text-ink"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
