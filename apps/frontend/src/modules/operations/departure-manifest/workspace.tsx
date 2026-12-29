'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';
import { DepartureManifestPanel } from './departure-manifest-panel';

type DepartureOption = {
  id: string;
  departureReference: string;
  startsAt: string;
  status: string;
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : 'Tanggal tidak tersedia';
}

function safeError(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) {
    return 'Akun ini belum memiliki izin membaca daftar Departure.';
  }
  return 'Daftar Departure gagal dimuat. Periksa koneksi lalu coba kembali.';
}

export function DepartureManifestWorkspace() {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canReadDeparture = ownerBypass || session.permissions.includes('scheduling.departure.read');
  const canReadManifest =
    ownerBypass ||
    (session.permissions.includes('operations.manifest.read') &&
      session.permissions.includes('participant.pii.read'));
  const [departures, setDepartures] = useState<DepartureOption[]>([]);
  const [departureId, setDepartureId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDepartures = useCallback(async () => {
    if (!canReadDeparture || !canReadManifest) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest<{ data: DepartureOption[] }>('/admin/scheduling/departures');
      setDepartures(result.data);
      setDepartureId((current) =>
        result.data.some((item) => item.id === current) ? current : (result.data[0]?.id ?? ''),
      );
    } catch (cause) {
      setError(safeError(cause));
      setDepartures([]);
      setDepartureId('');
    } finally {
      setLoading(false);
    }
  }, [canReadDeparture, canReadManifest]);

  useEffect(() => {
    void loadDepartures();
  }, [loadDepartures]);

  if (!canReadDeparture || !canReadManifest) {
    return (
      <section className="space-y-3">
        <header>
          <p className="text-sm font-medium text-forest">OPERASIONAL KEBERANGKATAN</p>
          <h1 className="mt-2 font-editorial text-3xl text-ink">Manifest peserta</h1>
        </header>
        <p className="border-l-2 border-amber-500 bg-amber-50 px-3 py-3 text-sm text-amber-950">
          Workspace Manifest memerlukan izin scheduling.departure.read, operations.manifest.read,
          dan participant.pii.read.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <header className="border-b border-slate-300 pb-6">
        <p className="text-sm font-medium text-forest">Ruang kerja · OPERASIONAL</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Manifest peserta</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
          Pilih Departure untuk melihat peserta terkonfirmasi dan kontak tersamarkan. Manifest
          adalah daftar operasional, bukan absensi atau keputusan kelayakan destinasi.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-[min(100%,24rem)] flex-1 gap-1 text-sm font-medium text-ink">
          Departure
          <select
            value={departureId}
            onChange={(event) => setDepartureId(event.target.value)}
            disabled={loading || departures.length === 0}
            className="min-h-11 border border-slate-300 bg-white px-3"
          >
            {departures.length === 0 ? <option value="">Tidak ada Departure</option> : null}
            {departures.map((item) => (
              <option key={item.id} value={item.id}>
                {item.departureReference} · {formatDate(item.startsAt)} · {item.status}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void loadDepartures()}
          disabled={loading}
          className="min-h-11 border border-slate-300 px-4 text-sm font-medium text-ink disabled:opacity-50"
        >
          Muat ulang
        </button>
      </div>

      {loading ? (
        <p role="status" className="text-sm text-ink-secondary">
          Memuat Departure…
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}
      {!loading && !error && departures.length === 0 ? (
        <p className="border-y border-slate-200 py-5 text-sm text-ink-secondary">
          Belum ada Departure yang dapat dipilih.
        </p>
      ) : null}
      {!loading && !error && departureId ? (
        <DepartureManifestPanel key={departureId} departureId={departureId} />
      ) : null}
    </section>
  );
}
