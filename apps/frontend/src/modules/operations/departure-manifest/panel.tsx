'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';

type Manifest = {
  departure: {
    id: string;
    departureReference: string;
    startsAt: string;
    status: string;
  };
  registeredCount: number;
  participants: Array<{
    bookingReference: string;
    participantReference: string;
    fullName: string;
    phoneMasked: string | null;
    intakeComplete: boolean;
  }>;
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : '—';
}

function safeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return 'Akun ini belum memiliki izin membaca manifest dan data kontak peserta.';
    if (error.status === 404) return 'Departure tidak ditemukan atau tidak lagi tersedia.';
    if (error.code === 'MANIFEST_CONTACT_UNAVAILABLE') {
      return 'Kontak tersamarkan belum dapat dibaca. Minta Owner memeriksa konfigurasi perlindungan data.';
    }
    return 'Manifest gagal dimuat (' + error.code + ').';
  }
  return 'Koneksi ke server gagal. Periksa jaringan lalu coba kembali.';
}

type Props = { departureId: string };

export function DepartureManifestPanel({ departureId }: Props) {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canReadManifest =
    ownerBypass ||
    (session.permissions.includes('operations.manifest.read') &&
      session.permissions.includes('participant.pii.read'));
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!canReadManifest) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest<Manifest>(
        `/admin/operations/departures/${encodeURIComponent(departureId)}/manifest`,
      );
      setManifest(result);
    } catch (cause) {
      setError(safeError(cause));
    } finally {
      setLoading(false);
    }
  }, [canReadManifest, departureId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section
      className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5"
      aria-labelledby="departure-manifest-heading"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-forest">OPERASIONAL KEBERANGKATAN</p>
          <h3 id="departure-manifest-heading" className="mt-1 font-editorial text-2xl text-ink">
            Manifest peserta
          </h3>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Peserta terdaftar dari Booking terkonfirmasi dan alokasi aktif. Manifest bukan absensi.
          </p>
        </div>
        {canReadManifest ? (
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="min-h-9 border border-slate-300 px-3 text-xs font-medium text-ink disabled:opacity-50"
          >
            Muat ulang manifest
          </button>
        ) : null}
      </header>

      {!canReadManifest ? (
        <p className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Membaca manifest memerlukan izin operations.manifest.read dan participant.pii.read.
        </p>
      ) : loading ? (
        <p role="status" className="py-3 text-sm text-ink-secondary">
          Memuat manifest peserta…
        </p>
      ) : error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      ) : manifest ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-2 border-y border-slate-200 py-3">
            <div>
              <p className="text-sm font-semibold text-ink">
                {manifest.departure.departureReference}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {formatDate(manifest.departure.startsAt)} · {manifest.departure.status}
              </p>
            </div>
            <p className="text-sm text-ink-secondary">
              <strong className="text-ink">{manifest.registeredCount}</strong> peserta terdaftar
            </p>
          </div>
          {manifest.participants.length === 0 ? (
            <p className="border-y border-slate-200 py-4 text-sm text-ink-secondary">
              Belum ada peserta terdaftar yang memenuhi syarat untuk Departure ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead className="bg-surface text-xs text-ink-secondary">
                  <tr>
                    <th className="px-3 py-2 font-medium">Peserta</th>
                    <th className="px-3 py-2 font-medium">Reference</th>
                    <th className="px-3 py-2 font-medium">Booking</th>
                    <th className="px-3 py-2 font-medium">Kontak</th>
                    <th className="px-3 py-2 font-medium">Kelengkapan data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {manifest.participants.map((participant) => (
                    <tr key={participant.participantReference}>
                      <th scope="row" className="px-3 py-3 text-sm font-medium text-ink">
                        {participant.fullName}
                      </th>
                      <td className="px-3 py-3 text-xs text-ink-secondary">
                        {participant.participantReference}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-secondary">
                        {participant.bookingReference}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-secondary">
                        {participant.phoneMasked ?? 'Tidak tersedia'}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-secondary">
                        {participant.intakeComplete ? 'Lengkap' : 'Perlu ditinjau'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs leading-5 text-ink-muted">
            Nomor telepon ditampilkan tersamarkan. NIK, alamat, data kesehatan, kontak darurat, dan
            catatan pribadi tidak ditampilkan.
          </p>
        </>
      ) : null}
    </section>
  );
}
