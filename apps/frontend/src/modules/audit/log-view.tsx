'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';

type AuditEvent = {
  id: string;
  actorName: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  outcome: string;
  reason: string | null;
  requestId: string | null;
  beforeData: unknown;
  afterData: unknown;
  metadata: unknown;
  createdAt: string;
};
type AuditResponse = {
  items: AuditEvent[];
  meta: { limit: number; offset: number; total: number };
};
type FilterState = { action: string; outcome: string; from: string; to: string };
const initialFilters: FilterState = { action: '', outcome: '', from: '', to: '' };
const formatDate = (value: string) =>
  new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value));

export function AuditLogView() {
  const [items, setItems] = useState<AuditEvent[]>([]);
  const [meta, setMeta] = useState<AuditResponse['meta']>({ limit: 50, offset: 0, total: 0 });
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [applied, setApplied] = useState<FilterState>(initialFilters);
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ limit: '50', offset: String(offset) });
    if (applied.action.trim()) params.set('action', applied.action.trim().toUpperCase());
    if (applied.outcome) params.set('outcome', applied.outcome);
    if (applied.from) params.set('from', new Date(applied.from).toISOString());
    if (applied.to) params.set('to', new Date(applied.to).toISOString());
    apiRequest<AuditResponse>('/admin/audit-events?' + params.toString())
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setMeta(result.meta);
      })
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof ApiError ? cause.code : 'AUDIT_LOG_READ_FAILED');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, offset, reload]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setApplied(filters);
    setSelected(null);
  }

  const selectedEvent = items.find((item) => item.id === selected) ?? null;
  const hasNext = offset + meta.limit < meta.total;

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Keamanan · Audit</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Audit Log</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Catatan tindakan Owner dan Admin. Riwayat bersifat immutable; halaman ini hanya
          menyediakan pencarian dan pembacaan.
        </p>
      </section>

      <form
        onSubmit={applyFilters}
        className="grid gap-3 border-y border-slate-200 py-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <label className="text-xs font-medium text-ink-secondary">
          Kode tindakan
          <input
            value={filters.action}
            onChange={(event) =>
              setFilters((current) => ({ ...current, action: event.target.value }))
            }
            placeholder="TRAVEL_PRODUCT_PUBLISHED"
            className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
          />
        </label>
        <label className="text-xs font-medium text-ink-secondary">
          Hasil
          <select
            value={filters.outcome}
            onChange={(event) =>
              setFilters((current) => ({ ...current, outcome: event.target.value }))
            }
            className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
          >
            <option value="">Semua hasil</option>
            <option value="SUCCESS">Berhasil</option>
            <option value="DENIED">Ditolak</option>
            <option value="FAILED">Gagal</option>
          </select>
        </label>
        <label className="text-xs font-medium text-ink-secondary">
          Dari waktu
          <input
            type="datetime-local"
            value={filters.from}
            onChange={(event) =>
              setFilters((current) => ({ ...current, from: event.target.value }))
            }
            className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
          />
        </label>
        <label className="text-xs font-medium text-ink-secondary">
          Sampai waktu
          <input
            type="datetime-local"
            value={filters.to}
            onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value }))}
            className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
          />
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-900"
          >
            Terapkan
          </button>
          <button
            type="button"
            onClick={() => {
              setFilters(initialFilters);
              setApplied(initialFilters);
              setOffset(0);
              setSelected(null);
            }}
            className="min-h-10 border border-slate-300 px-3 text-sm text-ink"
          >
            Reset
          </button>
        </div>
      </form>

      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          Audit Log gagal dimuat ({error}). Periksa permission audit.read.
        </p>
      ) : null}
      {loading ? (
        <p role="status" className="py-8 text-sm text-ink-secondary">
          Memuat riwayat tindakan…
        </p>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <p className="border-y border-slate-200 py-8 text-sm text-ink-secondary">
          Tidak ada event untuk filter ini.
        </p>
      ) : null}

      {!loading && !error && items.length > 0 ? (
        <div className="overflow-x-auto border-y border-slate-200">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-ink-secondary">
              <tr>
                <th className="px-3 py-3 font-medium">Tanggal / waktu</th>
                <th className="px-3 py-3 font-medium">Akun</th>
                <th className="px-3 py-3 font-medium">Tindakan</th>
                <th className="px-3 py-3 font-medium">Objek</th>
                <th className="px-3 py-3 font-medium">Hasil</th>
                <th className="px-3 py-3 font-medium">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => (
                <tr key={item.id} className={selected === item.id ? 'bg-brand-50/60' : 'bg-white'}>
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-ink-secondary">
                    {formatDate(item.createdAt)}
                  </td>
                  <td className="px-3 py-3 font-medium text-ink">{item.actorName}</td>
                  <td className="px-3 py-3 font-mono text-xs text-ink">{item.action}</td>
                  <td className="px-3 py-3 text-xs text-ink-secondary">
                    {item.entityType}
                    <span className="block max-w-40 truncate">{item.entityId}</span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-xs font-semibold">{item.outcome}</span>
                  </td>
                  <td className="max-w-64 px-3 py-3 text-xs text-ink-secondary">
                    <button
                      type="button"
                      onClick={() =>
                        setSelected((current) => (current === item.id ? null : item.id))
                      }
                      className="text-left underline decoration-slate-400 underline-offset-2 hover:text-forest"
                    >
                      {item.reason ?? 'Lihat detail event'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {selectedEvent ? (
        <section
          className="space-y-3 border border-slate-200 bg-white p-4 sm:p-5"
          aria-label="Detail audit event"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-ink">Detail tindakan</h2>
              <p className="mt-1 text-xs text-ink-muted">{selectedEvent.id}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs text-forest underline"
            >
              Tutup detail
            </button>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-muted">Aktor</dt>
              <dd className="mt-1 text-ink">{selectedEvent.actorName}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Request ID</dt>
              <dd className="mt-1 break-all font-mono text-xs text-ink">
                {selectedEvent.requestId ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Target</dt>
              <dd className="mt-1 text-ink">
                {selectedEvent.entityType} · {selectedEvent.entityId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Keterangan</dt>
              <dd className="mt-1 text-ink">{selectedEvent.reason ?? '—'}</dd>
            </div>
          </dl>
          <div className="grid gap-3 lg:grid-cols-3">
            {(['beforeData', 'afterData', 'metadata'] as const).map((key) => (
              <div key={key} className="min-w-0">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                  {key}
                </h3>
                <pre className="mt-2 max-h-64 overflow-auto bg-slate-50 p-3 text-[11px] leading-5 text-ink">
                  {JSON.stringify(selectedEvent[key], null, 2) ?? '—'}
                </pre>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <p className="text-xs text-ink-muted">
          Total {meta.total} event · Halaman {Math.floor(offset / meta.limit) + 1}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={offset === 0 || loading}
            onClick={() => setOffset((current) => Math.max(0, current - meta.limit))}
            className="min-h-9 border border-slate-300 px-3 text-xs disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <button
            type="button"
            disabled={!hasNext || loading}
            onClick={() => setOffset((current) => current + meta.limit)}
            className="min-h-9 border border-slate-300 px-3 text-xs disabled:opacity-40"
          >
            Berikutnya
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => setReload((current) => current + 1)}
            className="min-h-9 border border-slate-300 px-3 text-xs disabled:opacity-40"
          >
            Muat ulang
          </button>
        </div>
      </div>
    </div>
  );
}
