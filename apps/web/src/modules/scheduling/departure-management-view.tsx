'use client';

import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';

type Departure = {
  id: string;
  departureReference: string;
  productTitle: string;
  productSlug: string;
  packageName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  capacityUnit: string;
  capacityTotal: number;
  capacityAllocated: number;
  capacityAvailable: number;
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : '—';
}

export function DepartureManagementView() {
  const [items, setItems] = useState<Departure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void apiRequest<{ data: Departure[] }>('/admin/scheduling/departures')
      .then((result) => { if (active) setItems(result.data); })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof ApiError ? cause.code : 'SCHEDULE_READ_FAILED');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <section className="space-y-6">
      <header className="border-b border-slate-300 pb-6">
        <p className="text-sm font-medium text-forest">Ruang kerja · OPERASIONAL</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Jadwal keberangkatan</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
          Jadwal dan kapasitas dibaca langsung dari Departure backend. Ketersediaan selalu divalidasi ulang saat checkout.
        </p>
      </header>
      {loading ? <p role="status" className="py-8 text-sm text-ink-secondary">Memuat jadwal…</p>
        : error ? <div role="alert" className="border-y border-red-300 py-6 text-sm text-red-800">Jadwal tidak dapat dimuat ({error}). Muat ulang setelah koneksi dan izin diperiksa.</div>
        : items.length === 0 ? <div className="border-y border-slate-300 py-8"><h2 className="font-editorial text-2xl text-ink">Belum ada Departure</h2><p className="mt-2 text-sm text-ink-secondary">Departure yang dibuat melalui workflow Scheduling akan tampil di sini.</p></div>
        : <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-surface text-xs text-ink-secondary"><tr>
              <th className="px-4 py-3 font-medium">Departure</th><th className="px-4 py-3 font-medium">Produk / Paket</th>
              <th className="px-4 py-3 font-medium">Mulai</th><th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Kapasitas</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => <tr key={item.id} className="hover:bg-surface">
                <th className="px-4 py-4 text-sm font-medium text-ink">{item.departureReference}</th>
                <td className="px-4 py-4 text-sm text-ink-secondary">{item.productTitle}{item.packageName ? ` · ${item.packageName}` : ''}</td>
                <td className="px-4 py-4 text-sm text-ink-secondary">{formatDate(item.startsAt)}</td>
                <td className="px-4 py-4 text-xs font-medium text-forest">{item.status}</td>
                <td className="px-4 py-4 text-sm tabular-nums text-ink-secondary">{item.capacityAllocated}/{item.capacityTotal} {item.capacityUnit.toLowerCase()} · sisa {item.capacityAvailable}</td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
  );
}
