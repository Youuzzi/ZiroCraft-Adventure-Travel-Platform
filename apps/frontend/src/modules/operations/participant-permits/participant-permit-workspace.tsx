'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';

type Departure = {
  id: string;
  departureReference: string;
  startsAt: string;
  status: string;
};

type PermitWorkspace = {
  departure: Departure;
  participants: Array<{
    participantReference: string;
    bookingReference: string;
    hikingBookingCode: string | null;
    updatedAt: string;
    recorded: boolean;
  }>;
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Akun ini belum memiliki izin workspace Permits.';
    if (error.status === 404) return 'Departure atau peserta tidak lagi berada dalam scope aktif.';
    if (error.code === 'PARTICIPANT_PERMIT_VERSION_CONFLICT') {
      return 'Data peserta berubah di tempat lain. Muat ulang sebelum menyimpan lagi.';
    }
    return 'Data izin belum berhasil dimuat atau disimpan (' + error.code + ').';
  }
  return 'Koneksi ke server gagal. Periksa jaringan lalu coba kembali.';
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : 'Tanggal tidak tersedia';
}

type Props = { initialDepartureId?: string };

export function ParticipantPermitWorkspace({ initialDepartureId }: Props) {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canReadPermit = ownerBypass || session.permissions.includes('participant.permit.read');
  const canManagePermit = ownerBypass || session.permissions.includes('participant.permit.manage');
  const canReadDeparture = ownerBypass || session.permissions.includes('scheduling.departure.read');
  const [departures, setDepartures] = useState<Departure[]>([]);
  const [departureId, setDepartureId] = useState(initialDepartureId ?? '');
  const [workspace, setWorkspace] = useState<PermitWorkspace | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loadingDepartures, setLoadingDepartures] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [savingReference, setSavingReference] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadDepartures = useCallback(async () => {
    if (!canReadPermit || !canReadDeparture) {
      setLoadingDepartures(false);
      return;
    }
    setLoadingDepartures(true);
    setError('');
    try {
      const result = await apiRequest<{ data: Departure[] }>('/admin/scheduling/departures');
      setDepartures(result.data);
      setDepartureId((current) => {
        if (initialDepartureId && result.data.some((item) => item.id === initialDepartureId))
          return initialDepartureId;
        return result.data.some((item) => item.id === current)
          ? current
          : (result.data[0]?.id ?? '');
      });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoadingDepartures(false);
    }
  }, [canReadDeparture, canReadPermit, initialDepartureId]);

  const loadWorkspace = useCallback(async () => {
    if (!canReadPermit || !departureId) {
      setWorkspace(null);
      return;
    }
    setLoadingWorkspace(true);
    setError('');
    try {
      const result = await apiRequest<PermitWorkspace>(
        `/admin/operations/departures/${encodeURIComponent(departureId)}/permits`,
      );
      setWorkspace(result);
      setDrafts(
        Object.fromEntries(
          result.participants.map((item) => [
            item.participantReference,
            item.hikingBookingCode ?? '',
          ]),
        ),
      );
    } catch (cause) {
      setError(errorMessage(cause));
      setWorkspace(null);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [canReadPermit, departureId]);

  useEffect(() => {
    void loadDepartures();
  }, [loadDepartures]);
  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function saveCode(
    event: FormEvent<HTMLFormElement>,
    participant: PermitWorkspace['participants'][number],
  ) {
    event.preventDefault();
    const code = (drafts[participant.participantReference] ?? '').trim();
    if (!canManagePermit || !code || code.length > 100) return;
    if (
      !window.confirm(
        'Simpan atau ganti kode izin resmi untuk peserta ' + participant.participantReference + '?',
      )
    )
      return;

    setSavingReference(participant.participantReference);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        `/admin/operations/departures/${encodeURIComponent(departureId)}/permits/${encodeURIComponent(participant.participantReference)}`,
        {
          method: 'PUT',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            hikingBookingCode: code,
            expectedUpdatedAt: participant.updatedAt,
          }),
        },
      );
      setNotice('Kode izin peserta berhasil dicatat.');
      await loadWorkspace();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSavingReference('');
    }
  }

  if (!canReadPermit || !canReadDeparture) {
    return (
      <p className="border-l-2 border-amber-500 bg-amber-50 px-3 py-3 text-sm text-amber-950">
        Workspace Permits memerlukan izin participant.permit.read dan scheduling.departure.read.
      </p>
    );
  }

  return (
    <section
      className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5"
      aria-labelledby="participant-permits-heading"
    >
      <header>
        <p className="text-xs font-semibold text-forest">OPERASIONAL KEBERANGKATAN</p>
        <h2 id="participant-permits-heading" className="mt-1 font-editorial text-2xl text-ink">
          Pencatatan kode izin peserta
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-secondary">
          Catat kode resmi yang sudah diterima NUN. “Belum dicatat” bukan penilaian bahwa izin belum
          terpenuhi; aturan dan dokumen tiap destinasi tetap ditentukan serta dikomunikasikan Owner.
        </p>
        <button
          type="button"
          onClick={() => {
            void loadDepartures();
            if (departureId) void loadWorkspace();
          }}
          disabled={loadingDepartures || loadingWorkspace}
          className="mt-3 min-h-9 border border-slate-300 px-3 text-xs font-medium text-ink disabled:opacity-50"
        >
          Muat ulang pencatatan
        </button>
      </header>

      <label className="grid max-w-xl gap-1 text-sm font-medium text-ink">
        Departure
        <select
          value={departureId}
          onChange={(event) => setDepartureId(event.target.value)}
          disabled={loadingDepartures || departures.length === 0}
          className="min-h-11 border border-slate-300 bg-white px-3"
        >
          {departures.length === 0 ? <option value="">Tidak ada Departure</option> : null}
          {departures.map((item) => (
            <option key={item.id} value={item.id}>
              {item.departureReference} · {formatDate(item.startsAt)}
            </option>
          ))}
        </select>
      </label>

      {loadingDepartures ? (
        <p role="status" className="text-sm text-ink-secondary">
          Memuat Departure…
        </p>
      ) : null}
      {!loadingDepartures && !error && departures.length === 0 ? (
        <p className="border-y border-slate-200 py-4 text-sm text-ink-secondary">
          Belum ada Departure yang dapat dipilih.
        </p>
      ) : null}
      {loadingWorkspace ? (
        <p role="status" className="text-sm text-ink-secondary">
          Memuat data pencatatan kode…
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
      {notice ? (
        <p
          role="status"
          className="border-l-2 border-forest bg-green-50 px-3 py-2 text-sm text-green-950"
        >
          {notice}
        </p>
      ) : null}

      {!loadingDepartures && !loadingWorkspace && !error && workspace ? (
        workspace.participants.length === 0 ? (
          <p className="border-y border-slate-200 py-4 text-sm text-ink-secondary">
            Belum ada peserta aktif dengan Booking terkonfirmasi dan alokasi aktif pada Departure
            ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead className="bg-surface text-xs text-ink-secondary">
                <tr>
                  <th className="px-3 py-2 font-medium">Peserta</th>
                  <th className="px-3 py-2 font-medium">Booking</th>
                  <th className="px-3 py-2 font-medium">Kode izin resmi</th>
                  <th className="px-3 py-2 font-medium">Pencatatan</th>
                  {canManagePermit ? <th className="px-3 py-2 font-medium">Tindakan</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {workspace.participants.map((participant) => {
                  const draft = drafts[participant.participantReference] ?? '';
                  const changed = draft.trim() !== (participant.hikingBookingCode ?? '');
                  return (
                    <tr key={participant.participantReference}>
                      <th scope="row" className="px-3 py-3 text-xs font-medium text-ink">
                        {participant.participantReference}
                      </th>
                      <td className="px-3 py-3 text-xs text-ink-secondary">
                        {participant.bookingReference}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-secondary">
                        {canManagePermit ? (
                          <input
                            aria-label={'Kode izin ' + participant.participantReference}
                            required
                            minLength={1}
                            maxLength={100}
                            value={draft}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [participant.participantReference]: event.target.value,
                              }))
                            }
                            className="min-h-9 w-full border border-slate-300 px-2"
                          />
                        ) : (
                          (participant.hikingBookingCode ?? 'Tidak dibuka')
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-secondary">
                        {participant.recorded ? 'Kode tercatat' : 'Belum dicatat'}
                      </td>
                      {canManagePermit ? (
                        <td className="px-3 py-3">
                          <form onSubmit={(event) => void saveCode(event, participant)}>
                            <button
                              type="submit"
                              disabled={!changed || !draft.trim() || savingReference !== ''}
                              className="min-h-9 border border-forest px-3 text-xs font-medium text-forest disabled:opacity-50"
                            >
                              {savingReference === participant.participantReference
                                ? 'Menyimpan…'
                                : 'Simpan kode'}
                            </button>
                          </form>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </section>
  );
}
