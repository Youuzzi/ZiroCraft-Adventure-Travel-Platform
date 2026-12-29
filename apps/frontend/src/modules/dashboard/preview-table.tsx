'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { DashboardPreviewRow } from '@/features/dashboard/dashboard-preview-data';

type DashboardSection = {
  title: string;
  description: string;
  emptyMessage: string;
};

export function DashboardPreviewTable({
  section,
  rows,
}: {
  section: DashboardSection;
  rows: DashboardPreviewRow[];
}) {
  const apiMode = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('ALL');
  const statuses = [...new Set(rows.map((row) => row.status))];
  const filteredRows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('id-ID');
    return rows.filter((row) => {
      const matchesQuery = `${row.primary} ${row.secondary} ${row.id}`
        .toLocaleLowerCase('id-ID')
        .includes(normalized);
      return matchesQuery && (status === 'ALL' || row.status === status);
    });
  }, [query, rows, status]);

  function resetFilters() {
    setQuery('');
    setStatus('ALL');
  }

  return (
    <section className="space-y-6">
      <header>
        <p className="text-xs font-semibold text-forest">
          {apiMode ? 'Workspace module · READ ONLY' : 'Workspace module · DEMO'}
        </p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">{section.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">{section.description}</p>
      </header>

      <aside className="border-l-2 border-accent bg-surface p-4 text-sm leading-6 text-ink-secondary sm:p-5">
        {apiMode
          ? 'Mode baca. Data yang tersedia berasal dari endpoint backend; tindakan tambah, ubah, dan publikasi belum diaktifkan untuk modul ini.'
          : 'Preview only. Records marked SAMPLE or DEMO are not operational data. This workspace has no authenticated user and cannot edit packages, confirm bookings, assign crew, or change finances.'}
      </aside>

      <div className="flex flex-col gap-3 border-y border-slate-300 py-4 sm:flex-row sm:items-end">
        <label className="relative block flex-1">
          <span className="sr-only">Cari {section.title.toLowerCase()}</span>
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={apiMode ? 'Cari data' : 'Cari data demo'}
            className="min-h-11 w-full border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        {statuses.length > 1 && (
          <label className="grid gap-1 text-xs text-ink-muted">
            Status
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="min-h-11 min-w-44 border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            >
              <option value="ALL">Semua status</option>
              {statuses.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        )}
        <p className="pb-3 text-xs text-ink-muted">{filteredRows.length} baris</p>
      </div>

      {filteredRows.length ? (
        <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead className="bg-surface text-xs text-ink-secondary">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Nama / referensi
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Rincian
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {apiMode ? 'Status' : 'Status demo'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.map((row) => (
                <tr key={row.id} className="hover:bg-surface">
                  <th scope="row" className="px-4 py-4 text-sm font-medium text-ink">
                    {row.primary}
                  </th>
                  <td className="px-4 py-4 text-sm text-ink-secondary">{row.secondary}</td>
                  <td className="px-4 py-4 text-xs font-medium text-forest">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="border-y border-slate-300 py-8">
          <p className="font-editorial text-2xl text-ink">
            {rows.length
              ? apiMode
                ? 'Tidak ada data yang cocok.'
                : 'Tidak ada data demo yang cocok.'
              : section.emptyMessage}
          </p>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">
            {rows.length
              ? 'Ubah pencarian atau filter untuk menampilkan baris lain.'
              : 'Nilai operasional hanya dapat ditampilkan setelah kontrak dan sumber datanya tersedia.'}
          </p>
          {(query || status !== 'ALL') && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 min-h-10 text-sm font-semibold text-ink underline decoration-border underline-offset-4 hover:text-forest"
            >
              Hapus filter
            </button>
          )}
        </div>
      )}
    </section>
  );
}
